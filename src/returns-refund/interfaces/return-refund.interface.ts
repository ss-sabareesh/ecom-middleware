export interface RefundInterface{
    qdfId: string | number;
    cancellationNotes: string;
    orderInfo: {
        orderId: number;
        refundTotal: number;
        paymentMethod: string;
        isPartialRefund: boolean;
        paymentStatus: string;
        paymentProviderId: string;
        currencyCode: string;
        orderResult: object
    },
    returnId: number
    orderNotes: object | string;
    isCancellation: boolean;
    isFailureRefund?: boolean;
}