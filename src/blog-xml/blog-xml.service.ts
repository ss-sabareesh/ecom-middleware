import { HttpStatus, Injectable } from '@nestjs/common';
import { Builder } from 'xml2js';
import { ConfigService } from '@nestjs/config';
import { ContentStackAgentService } from 'src/content-stack-agent/content-stack-agent.service';
import FormData from 'form-data';

@Injectable()
export class BlogXMLService {
  private builder: Builder;
  private feBaseURL;
  constructor(
    private config: ConfigService,
    private csAgent: ContentStackAgentService,
  ) {
    this.builder = new Builder();
    this.feBaseURL = config.get('FE_BASE_URL');
  }

  async generateBlogXML() {
    try {
      const data = await this.csAgent.getSingleEntry(
        'page_dokkan',
        'blt22e095702369f5e8',
      );

      function convertAPIDataToBlogData(APIData, feBaseURL) {
        return {
          rss: {
            channel: {
              item: {
                id: APIData.uid,
                item_type: 'KLEVU_CMS',
                title: APIData.seo.title,
                link: `${feBaseURL}${APIData.url}`,
                published_at: new Date(APIData.publish_details[0].time)
                  .toISOString()
                  .split('T')[0],
                image_link: 'https://your.website/page.jpg',
                description: APIData.seo.description,
              },
            },
          },
        };
      }

      const blogData = convertAPIDataToBlogData(data.entry, this.feBaseURL);

      const xml = this.builder.buildObject(blogData);

      const formData = new FormData();

      const buffer = Buffer.from(xml, 'utf-8');
      formData.append('asset[upload]', buffer, {
        filename: 'faq-blog.xml',
        contentType: 'application/xml',
      });

      const uploadedFile = await this.csAgent.updateAssets(formData);

      return {
        statusCode: HttpStatus.OK,
        message: 'XML data generated',
        data: uploadedFile.asset,
      };
    } catch (error) {
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        error: 'error',
      };
    }
  }
}
