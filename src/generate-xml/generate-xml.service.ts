import { HttpStatus, Injectable } from '@nestjs/common';
import { Builder } from 'xml2js';
import { ConfigService } from '@nestjs/config';
import { ContentStackAgentService } from 'src/content-stack-agent/content-stack-agent.service';
import FormData from 'form-data';
import { BcAgentService } from 'src/bc-agent/bc-agent.service';

@Injectable()
export class GenerateXMLService {
  private builder: Builder;
  private feBaseURL;

  constructor(
    private config: ConfigService,
    private csAgent: ContentStackAgentService,
    private bcAgent: BcAgentService,
  ) {
    this.builder = new Builder();
    this.feBaseURL = config.get('FE_BASE_URL');
  }

  async generateBrandKlevuXML() {
    try {
      const brandData = await this.convertAPIDataToBrandData();

      const xml = this.builder.buildObject(brandData);

      const formData = new FormData();

      const buffer = Buffer.from(xml, 'utf-8');

      formData.append('asset[upload]', buffer, {
        filename: 'dukkan-product-brands.xml',
        contentType: 'application/xml',
      });

      const uploadedFile = await this.csAgent.updateAssets(formData, this.config.get('KLEVU_BRAND_XML_ID'));

      return {
        statusCode: HttpStatus.OK,
        message: 'XML data generated',
        data: uploadedFile,
      };
    } catch (error) {
    
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        error: `error - ${error.error_message}`,
      };
    }
  }

  async convertAPIDataToBrandData() {
    const APIData = await this.bcAgent.getAllProducts();

    const brands = await this.bcAgent.getAllBrands();

    const items = await Promise.all(
      APIData.data.map(async (product: any) => {
        const brand = brands.data.find((brand: { id: any; }) => brand.id === product.brand_id);

        const attribute = {
              attribute: {
                id: 'brand',
                name: 'Brand',
                values: {
                  value: brand ? brand.name : "",
                },
              },
            };

        return {
          item: {
            id: product.id,
            item_type: 'KLEVU_CMS',
            title: product.name,
            link: `${this.feBaseURL}${product.url}`,
            image_link: `/product/${product.id}-${product.name
              .toLowerCase()
              .replace(/\s+/g, '-')}`,
            description: product.description,
            attributes: attribute,
          },
        };
      }),
    );
    
    return {
      rss: {
        channel: {
          items,
        },
      },
    };
  }

async generateArticlesXML() {
  try {
    const data = await this.csAgent.getAllEntries('pax_article_detail', {});

    function convertAPIDataToKlevuFeed(entries: any, feBaseURL = '') {
      const items = entries.map((entry: any) => {
        return {
          id: entry.uid,
          item_type: 'KLEVU_CMS',
          title: entry.title || '',
          link: `${feBaseURL}${entry.url || ''}`,
          published_at: entry.updated_at ? new Date(entry.updated_at).toISOString().split('T')[0] : '',
          image_link: entry.thumbnail.url || '',
          description: entry.short_description || '',
        };
      });

      return {
        rss: {
          channel: {
            item: items,
          },
        },
      };
    }

    const klevuFeed = convertAPIDataToKlevuFeed(data.entries, this.feBaseURL);
    
    const xml = this.builder.buildObject(klevuFeed);

    const buffer = Buffer.from(xml, 'utf-8');
    const formData = new FormData();
    formData.append('asset[upload]', buffer, {
      filename: 'faq-blog.xml',
      contentType: 'application/xml',
    });
    
    const faqBlogxmlAssetUID = 'bltee431dc89fc1fa9c'

    const uploadedFile = await this.csAgent.updateAssets(formData, faqBlogxmlAssetUID);

    return {
      statusCode: HttpStatus.OK,
      message: 'XML data generated and uploaded',
      data: uploadedFile.asset,
    };
  } catch (error) {
    return {
      statusCode: HttpStatus.BAD_REQUEST,
      error: `error - ${error?.error_message || error.message}`,
    };
  }
}
 
}
