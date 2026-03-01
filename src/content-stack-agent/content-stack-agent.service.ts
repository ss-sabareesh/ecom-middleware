import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpReqService } from '../http-req/http-req.service';
import { BcAgentService } from 'src/bc-agent/bc-agent.service';

@Injectable()
export class ContentStackAgentService {
  private basePath: string;
  private headers: {
    api_key: string;
    authorization: string;
    'Content-Type': string;
    branch: string;
  };
  private apiKey: string;
  private authorization: string;
  private headerId: string;
  private footerId: string;
  private environment: string;
  private xmlAssetsId: string;
  private branch:string

  constructor(
    private httpReq: HttpReqService,
    config: ConfigService,
    private bcAgent: BcAgentService,
  ) {
    this.basePath = config.get('CS_BASE_URL');
    this.apiKey = config.get('CS_API_KEY');
    this.authorization = config.get('CS_AUTHORIZATION');
    this.headerId = config.get('HEADER_UID');
    this.footerId = config.get('FOOTER_UID');
    this.environment = config.get('NODE_ENV');
    this.branch = config.get('CS_BRANCH');
    this.xmlAssetsId = config.get('CS_XML_ASSETS_ID');
    this.headers = {
      'Content-Type': 'application/json',
      api_key: `${this.apiKey}`,
      authorization: `${this.authorization}`,
      branch: `${this.branch}`
    };
  }
  
  async createEntry(contentType: string, data: object) {
    const url = `${this.basePath}/v3/content_types/${contentType}/entries`;
    return await this.httpReq.post(url, this.headers, data, true);
  }

  async updateEntry(contentType: string, entryUid:string, data: object) {
    const url = `${this.basePath}/v3/content_types/${contentType}/entries/${entryUid}`;
    return await this.httpReq.put(url, this.headers, data, true);
  }

  async publishEntries(data: object): Promise<any> {
    const url = `${this.basePath}/v3/bulk/publish`;
    return await this.httpReq.post(url, this.headers, data, true);
  }

  async deleteEntries(data: object): Promise<any> {
    const url = `${this.basePath}/v3/bulk/delete`;
    return await this.httpReq.post(url, this.headers, data, true);
  }
  
  async getAllEntries(contentTypeUid: string, params: object): Promise<any> {
    const url = `${this.basePath}/v3/content_types/${contentTypeUid}/entries`;
    return await this.httpReq.get(url, this.headers, params);
  }

  async getSingleEntry(
    content_type_uid: string,
    entry_uid: string,
  ): Promise<any> {
    const url = `${this.basePath}/v3/content_types/${content_type_uid}/entries/${entry_uid}?include_publish_details=true`;
    return await this.httpReq.get(url, this.headers);
  }

  async getAllReferencesOfContentType(content_type_uid: string): Promise<any> {
    const url = `${this.basePath}/v3/content_types/${content_type_uid}/references`;
    return await this.httpReq.get(url, this.headers);
  }

  async uploadAssets(formData: any): Promise<any> {
    const url = `${this.basePath}/v3/assets`;
    const headers = { ...this.headers,'Content-Type': 'multipart/form-data' };
    const response = await this.httpReq.post(url, headers, formData);
    return response;
  }

  async updateAssets(formData: any, assetId = ""): Promise<any> {
    const url = `${this.basePath}/v3/assets/${assetId.length === 0 ? this.xmlAssetsId : assetId}`;
    const headers = { ...this.headers,'Content-Type': 'multipart/form-data' };
    const response = await this.httpReq.put(url, headers, formData);
    return response;
  }
}
