import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

    async getPaymentTransactions(filters: any) {
    let {
        bc_order_id,
        mrn_number,
        amount,
        payment_method,
        status,
        from,
        to,
        page,
        limit,
    } = filters;

    page = Number(page);
    limit = Number(limit);

    if (isNaN(page) || page < 1) page = 1;
    if (isNaN(limit) || limit < 1) limit = 50;
    if (limit > 250) limit = 250;

    const skip = (page - 1) * limit;

    const payments = await this.prisma.paymentTransactionRecords.findMany({
        where: {
        ...(bc_order_id && { bc_order_id: Number(bc_order_id) }),
        ...(mrn_number && { mrn_number: { contains: mrn_number } }),
        ...(amount && { amount }),
        ...(payment_method && { payment_method }),
        ...(status && { status }),
        ...(from || to
            ? {
                created_at: {
                ...(from && { gte: new Date(from) }),
                ...(to && { lte: new Date(to) }),
                },
            }
            : {}),
        },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
    });

    // Enrich with logs
    const enrichedPayments = await Promise.all(
        payments.map(async (payment) => {
        const log = await this.prisma.apiLog.findFirst({
            where: {
            OR: [
                { bc_order_id: payment.bc_order_id },
                { reference_id: payment.mrn_number },
            ],
            },
            orderBy: { created_at: 'desc' }, // in case there are multiple, pick latest
        });

        return {
            ...payment,
            api_log: log ?? null,
        };
        })
    );

        return enrichedPayments;
    }


    async getApiLogs(filters: any) {
    let {
        entity,
        reference_id,
        payload_name,
        url,
        response_status,
        request_payload,
        bc_order_id,
        from,
        to,
        page,
        limit,
    } = filters;

    // Normalize pagination
    page = Number(page);
    limit = Number(limit);
    if (isNaN(page) || page < 1) page = 1;
    if (isNaN(limit) || limit < 1) limit = 50;
    if (limit > 250) limit = 250;
    const skip = (page - 1) * limit;

    // Handle bc_order_id (single or array)
    let bcOrderFilter = {};
    if (bc_order_id) {
        try {
        const bcOrderList = typeof bc_order_id === 'string'
            ? bc_order_id.split(',').map((id) => Number(id.trim())).filter(Boolean)
            : Array.isArray(bc_order_id)
            ? bc_order_id.map((id) => Number(id)).filter(Boolean)
            : [];

        if (bcOrderList.length === 1) {
            bcOrderFilter = { bc_order_id: bcOrderList[0] };
        } else if (bcOrderList.length > 1) {
            bcOrderFilter = { bc_order_id: { in: bcOrderList } };
        }
        } catch {}
    }

    // Handle reference_id (single or array)
    let referenceIdFilter = {};
    if (reference_id) {
        try {
        const refList = typeof reference_id === 'string'
            ? reference_id.split(',').map((r) => r.trim()).filter(Boolean)
            : Array.isArray(reference_id)
            ? reference_id.map((r) => r.trim()).filter(Boolean)
            : [];

        if (refList.length === 1) {
            referenceIdFilter = { reference_id: refList[0] };
        } else if (refList.length > 1) {
            referenceIdFilter = { reference_id: { in: refList } };
        }
        } catch {}
    }

    return this.prisma.apiLog.findMany({
        where: {
        ...(entity && { entity }),
        ...referenceIdFilter,
        ...(payload_name && { payload_name }),
        ...(url && { url: { contains: url } }),
        ...(request_payload && { request_payload: { contains: request_payload } }),
        ...(response_status === 'null' && { response_payload: null }),
        ...(response_status === 'not_null' && { NOT: { response_payload: null } }),
        ...(from || to
            ? {
                created_at: {
                ...(from && { gte: new Date(from) }),
                ...(to && { lte: new Date(to) }),
                },
            }
            : {}),
        ...bcOrderFilter,
        },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
    });
    }

}
