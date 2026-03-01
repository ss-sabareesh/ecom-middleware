import { Injectable } from '@nestjs/common';

@Injectable()
export class DateHelper {
    dsdTransactionDate(){
        const date = new Date();
        // const month = date.toLocaleString('dafault', { month: 'short' })
        const formattedDate = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}` 
        return  formattedDate;
    }
    
    formatDate(inputDate: string | number | Date, format: string){
        if (!inputDate) return '';
    
        const dateObj = new Date(inputDate);

        const padZero = (value: number) => (value < 10 ? `0${value}` : `${value}`);
        const parts = {
            yyyy: dateObj.getFullYear(),
            MM: padZero(dateObj.getMonth() + 1),
            dd: padZero(dateObj.getDate()),
            HH: padZero(dateObj.getHours()),
            hh: padZero(dateObj.getHours()),
            mm: padZero(dateObj.getMinutes()),
            ss: padZero(dateObj.getSeconds()),
            tt: dateObj.getHours() < 12 ? 'AM' : 'PM'  
        };

        return format.replace(/yyyy|MM|dd|HH|hh|mm|ss|tt/g, (match) => parts[match]);
    }

    convertUTCToQatarTime(utcString: string | number | Date) {
        // Create a date object from the UTC date string
        const date = new Date(utcString);
    
        // Get the UTC timestamp (milliseconds since epoch)
        const utcTimestamp = date.getTime();

        // Qatar is UTC+3, so we add 3 hours to the UTC date
        const qatarTimestamp = utcTimestamp + 3 * 60 * 60 * 1000;
        
        // Create a new date object for Qatar time
        const qatarTime = new Date(qatarTimestamp);

        // Format the date as dd/MM/yyyy hh:mm:ss
        const day = String(qatarTime.getUTCDate()).padStart(2, '0');
        const month = String(qatarTime.getUTCMonth() + 1).padStart(2, '0'); // Months are 0-based
        const year = qatarTime.getUTCFullYear();
        const hours = String(qatarTime.getUTCHours()).padStart(2, '0');
        const minutes = String(qatarTime.getUTCMinutes()).padStart(2, '0');
        const seconds = String(qatarTime.getUTCSeconds()).padStart(2, '0');

        return `${day}/${month}/${year} ${hours}:${minutes}:${seconds}`;
    }

    convertDOB(dateStr: any){
        const [day, month, year] = dateStr.split('-');
        return `${year}-${month}-${day}`;
    }
}