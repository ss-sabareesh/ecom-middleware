import { HttpService } from '@nestjs/axios';
import { HttpException, Injectable, Logger, Scope } from '@nestjs/common';
import { lastValueFrom, map, tap } from 'rxjs';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { ConfigService } from '@nestjs/config';
@Injectable()
export class HttpReqService {
    private proxyProtocol: string;
    private proxyHost: string;
    private proxyPort: number;
    private proxyUserName: string;
    private proxyUserPassword: string;
    private proxyUrl: string;
    private environment: string;
    private httpProxyAgent: { httpsAgent: HttpsProxyAgent<any>; };
    private readonly logger = new Logger(HttpReqService.name);

    constructor(
        private httpService:HttpService,
        config: ConfigService
    ){
        this.environment = config.get('NODE_ENV');
        if(this.environment == 'vdi-development'){
            this.proxyProtocol = config.get('PROXY_PROTOCOL');
            this.proxyHost = config.get('PROXY_HOST');
            this.proxyPort = config.get('PROXY_PORT');
            this.proxyUserName = config.get('PROXY_USERNAME');
            this.proxyUserPassword = config.get('PROXY_PASSWORD');        
            this.proxyUrl = `${this.proxyProtocol}://${this.proxyUserName}:${this.proxyUserPassword}@${this.proxyHost}:${this.proxyPort}`
            this.httpProxyAgent = {
                httpsAgent: new HttpsProxyAgent(this.proxyUrl)
            }
        }
    }

    async get(url: string, header:object, params?: object, proxy: any = false): Promise<any>{
        try {
            const config = {}
            if(proxy == true && this.environment == 'vdi-development'){
                Object.assign(config, this.httpProxyAgent);
            }
            Object.assign(config, {headers:header, params:params});
            // tap((res) => console.log('Response Data:', res)) ,
            return await lastValueFrom(
                this.httpService.get(url, config).pipe(map((res) => res.data))
            );
        } catch (error) {  
            let message = null; 
            this.logger.error(`Request URL - ${url}`);
            if(error.response != undefined){
                this.logger.error(error.response.data, error.response.status)
                if(error.response.status == 404){
                    message = 'Data not found'               
                }else if(error?.response?.data?.error?.errorDescription){
                    message = error?.response?.data?.error?.errorDescription
                }
                throw new HttpException({statusCode: error.response.status, message, isError: true, error: error?.response?.data?.[0] ? error.response.data[0] : error.response.data}, error.response.status)
            }
            this.logger.error(JSON.stringify(error))
            throw new HttpException(error, 400, {cause: new Error(error.data)})
        }
    }

    async post(url: string, header:object, body?: object, proxy:any = false, auth:any = null): Promise<any> {
        try {
            const config = {}
            if(proxy == true && this.environment == 'vdi-development'){
                Object.assign(config, this.httpProxyAgent);
            }
            if(auth != null){
                Object.assign(config, auth);
            }
            Object.assign(config, {headers: header});

            return await lastValueFrom(
                this.httpService.post(url, body, config).pipe(map((res) => res.data))
            );
        } catch (error) {
            // Default message and status
            let message = 'Unexpected error occurred';
            let statusCode = 400;
            let errorData: any = null;
            this.logger.error(`Request URL - ${url}`);

            if(error.response != undefined){
                this.logger.error("Response Undefined")
                
                const { status, data } = error.response;
                statusCode = status;
                errorData = data;

                if(error.response.status == 404){
                    message = 'Data not found'               
                }else if(error?.response?.data?.error?.errorDescription){
                    message = error?.response?.data?.error?.errorDescription
                }else if(error?.response?.data?.title){
                    message = error.response.data.title
                }else {
                    message = data?.message || `Request failed with status ${status}`;
                }

                this.logger.error(message, status);
            } else if (error.code) {
                errorData = { code: error.code, message: error.message };

                switch (error.code) {
                case 'ECONNREFUSED':
                    message = 'Connection refused by the target server';
                    statusCode = 502;
                    break;
                case 'ECONNRESET':
                    message = 'Connection was reset — possibly network or firewall issue';
                    statusCode = 502;
                    break;
                case 'ENOTFOUND':
                    message = 'Host not found — check the URL or DNS';
                    statusCode = 502;
                    break;
                case 'ETIMEDOUT':
                    message = 'Request timed out — server not responding';
                    statusCode = 504;
                    break;
                default:
                    message = error.message || 'Network error occurred';
                }
                this.logger.error(`${error.code}: ${message}`);                
            }else {
                // ✅ Fallback for unexpected error types
                errorData = error;
                message = error.message || 'Unknown error';
                this.logger.error(JSON.stringify(error));
            }
            const errorJson = { statusCode, message, isError: true, error: errorData }
            this.logger.error(JSON.stringify(errorJson));
            throw new HttpException(errorJson, statusCode);
        }        
    }

    async put(url: string, header:object, body?: object, proxy: any = false): Promise<any> {
        try {
            const config = {}
            if(proxy == true && this.environment == 'vdi-development'){
                Object.assign(config, this.httpProxyAgent);
            }
            Object.assign(config, {headers: header});

            return await lastValueFrom(
                this.httpService.put(url, body, config).pipe(map((res) => res.data))
            );
        } catch (error) {
            this.logger.error(`Request URL - ${url}`);
            if(error.response != undefined){
                this.logger.error(error.response.data, error.response.status)
                throw new HttpException(error.response.data, error.response.status)
            }
            this.logger.error(JSON.stringify(error))
            throw new HttpException(error, 400, {cause: new Error(error.data)})
        }        
    }

    async delete(url: string, header:object, body: object, proxy: any = false): Promise<any> {
        try {
            const config = {}
            if(proxy == true && this.environment == 'vdi-development'){
                Object.assign(config, this.httpProxyAgent);                
            }
            Object.assign(config, {headers: header});            
            
            return await lastValueFrom(
                this.httpService.delete(url, config).pipe(map((res) => res.data))
            );
        } catch (error) {
            this.logger.error(`Request URL - ${url}`);
            if(error.response != undefined){
                this.logger.error(error.response.data, error.response.status)
                throw new HttpException(error.response.data, error.response.status)
            }
            this.logger.error(JSON.stringify(error))
            throw new HttpException(error, 400, {cause: new Error(error.data)}) 
        }        
    }
}
