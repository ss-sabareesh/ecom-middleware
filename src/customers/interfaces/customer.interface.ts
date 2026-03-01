export interface CustomerUpsertInfo{
    firstName: string;
    lastName: string;
    middleName: string | null;
    email: string;
    memberProfileId: string | null;
    ffpNumber: string | null;
    title: string | null;
    countryCode: string | null;
    mobileNumber: string | null;
    dob: string | null;
    customerType: string,
    customerGroupName: string,
    customerGroupId: number,
    company: string | null,
    channelId:  number,
    department: string | null,
    staffId: string | null,
    relatedStaffId?: string | null
  }