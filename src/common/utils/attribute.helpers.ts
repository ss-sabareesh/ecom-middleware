import { Injectable } from '@nestjs/common';

@Injectable()
export class AttributeHelpers {
    transformCustomerAttributes(attributes: { data: any[]; }) {
        const result = <any>{};
        attributes.data.forEach((attributes) => {
          result[attributes.name] = attributes.id;
        });
        return result;
      }
    
    findValueByAttributeId(attributes: any[], customerId: any){
        return attributes.filter((attribute) => {
            return (attribute.attribute_id == customerId) ? attribute.attribute_value : null  
        })
    }

    async transformAttrValues(customer:any, customerAttributes:any) {
        const result = <any>{};
        if (customer?.data[0]?.attributes.length > 0) {
            customer.data[0].attributes.forEach((custAttr: { attribute_id: any; attribute_value: any; }) => {
                customerAttributes.data.forEach((attributes: any) => {
                    if (custAttr.attribute_id == attributes.id) {
                        result[attributes.name] = custAttr.attribute_value;
                    }
                })
            })
        }
        return result;
    }

    constructOrderComments(bcOrderComments: any, key?: string, value?: any){
        let jsonComments: any = {};
        const newOrderNotes = {};
    
        // Parse existing comments if available
        if (typeof bcOrderComments === "string" && bcOrderComments.trim().length !== 0) {
            try {
                jsonComments = JSON.parse(bcOrderComments);
            } catch (error) {
                console.error("Error parsing bcOrderComments:", error);
                jsonComments = {};
            }
        } else {
            jsonComments = bcOrderComments;
        }
    
        // Migrate old structure to new structure if needed
        if (jsonComments.transactions) {
            if (!Array.isArray(jsonComments.transactions)) {
                const oldTransactions = jsonComments.transactions;
                jsonComments.transactions = [];
    
                if (oldTransactions.debit) {
                    oldTransactions.debit.forEach((item: any) => {
                        jsonComments.transactions.push({ type: 'debit', ...item });
                    });
                }
    
                if (oldTransactions.refund) {
                    oldTransactions.refund.forEach((item: any) => {
                        jsonComments.transactions.push({ type: 'refund', ...item });
                    });
                }
            }
        } else {
            jsonComments.transactions = [];
        }
    
        // Add new transactions or other keys
        if (key === 'transactions') {
            jsonComments.transactions.push(value);
        } else {
            newOrderNotes[key] = value;
        }
    
        // Merge newOrderNotes into jsonComments (for non-transaction keys)
        Object.assign(jsonComments, newOrderNotes);
    
        return jsonComments;
    }
    
}
