import { z } from 'zod';
export const statuses = ['Saved','Applied','Interviewing','Offer','Rejected','Withdrawn'] as const;
export const locationCategories = ['Domestic','Overseas'] as const;
export const workModes = ['Remote','Onsite','Hybrid'] as const;
export const submissionRoutes = ['Company HR portal','Third-party recruitment site'] as const;
export const companyTypes = ['Consulting','In-house'] as const;
export const employmentTypes = ['Full-time','Part-time','Contractor'] as const;
export const languageOptions = ['Vietnamese','English','Japanese','Other'] as const;
const choice = (values: readonly [string,...string[]]) => z.union([z.literal(''),z.enum(values)]);
const date = z.string().refine(value => {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10) === value;
}, 'Enter a valid calendar date.');
const link = z.string().max(2048).trim().refine(value => {
  if (!value) return true;
  try { const url = new URL(value); return url.protocol === 'https:' && !!url.hostname && !url.username && !url.password; }
  catch { return false; }
}, 'Enter an absolute HTTPS URL without embedded credentials.');
export const applicationInput = z.object({
  position:z.string().trim().min(1,'Position is required.').max(200),
  company:z.string().trim().min(1,'Company is required.').max(200),
  status:z.enum(statuses),location:z.string().max(300),
  locationCategory:choice(locationCategories),workMode:choice(workModes),
  submissionRoute:choice(submissionRoutes),applicationLink:link,
  appliedDate:date,deadline:date,companyType:choice(companyTypes),employmentType:choice(employmentTypes),
  requiredLanguages:z.array(z.enum(languageOptions)).max(4).refine(v=>new Set(v).size===v.length),
  positionRequirement:z.string().max(30000),jobDescription:z.string().max(30000)
}).strict();
export type ApplicationInput=z.infer<typeof applicationInput>;
export type Application=ApplicationInput & {id:string;createdAt:string;updatedAt:string};
export type StatusFilter='All'|typeof statuses[number];
export type Result<T>={ok:true;data:T}|{ok:false;code:'VALIDATION'|'STORAGE'|'NOT_FOUND'|'DENIED';message:string};
export interface ApplicationApi {
  list(filter:StatusFilter):Promise<Result<Application[]>>;
  create(input:ApplicationInput):Promise<Result<Application>>;
  update(id:string,input:ApplicationInput):Promise<Result<Application>>;
  remove(id:string):Promise<Result<null>>;
}
export function emptyApplication():ApplicationInput {
  return {position:'',company:'',status:'Saved',location:'',locationCategory:'',workMode:'',submissionRoute:'',applicationLink:'',appliedDate:'',deadline:'',companyType:'',employmentType:'',requiredLanguages:[],positionRequirement:'',jobDescription:''};
}
