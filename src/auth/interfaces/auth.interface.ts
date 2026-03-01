export interface ReturnToken {
    token: string;
}

export interface AuthTokenPayload {
    bcCustomerId: number,
    email: string,
    qdfId: string,
    customerType: string,
    firstName: string
    ffpNumber?: string,
    lastName?: string,
    relatedStaffId?: string,
}
