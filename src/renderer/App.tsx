import {useEffect,useRef,useState,type FormEvent,type ReactNode,type ChangeEvent} from 'react';
import {applicationInput,emptyApplication,statuses,locationCategories,workModes,submissionRoutes,companyTypes,employmentTypes,languageOptions,type Application,type ApplicationInput,type StatusFilter} from '../shared/application';
function dateLabel(value:string){return value?new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z')):'No deadline';}
function Modal({title,children,onCancel}:{title:string;children:ReactNode;onCancel:()=>void}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const previous=document.activeElement as HTMLElement|null;ref.current?.showModal();return ()=>{ref.current?.close();previous?.focus();};},[]);
  return <dialog ref={ref} aria-labelledby="modal-title" onCancel={e=>{e.preventDefault();onCancel();}}><h2 id="modal-title">{title}</h2>{children}</dialog>;
}
export function App(){
  const [records,setRecords]=useState<Application[]>([]);
  const [filter,setFilter]=useState<StatusFilter>('All');
  const [selected,setSelected]=useState<Application|null>(null);
  const [draft,setDraft]=useState<ApplicationInput>(emptyApplication);
  const [baseline,setBaseline]=useState(JSON.stringify(emptyApplication()));
  const [open,setOpen]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
  const [errors,setErrors]=useState<Record<string,string>>({});
  const [saveError,setSaveError]=useState(''),[listError,setListError]=useState(''),[notice,setNotice]=useState('');
  const [guard,setGuard]=useState<{action:()=>void}|null>(null);
  const [deleting,setDeleting]=useState(false),[deleteError,setDeleteError]=useState('');
  const dirty=open&&JSON.stringify(draft)!==baseline;
  async function refresh(){
    setListError('');setLoading(true);
    try{const r=await window.applications.list('All');if(r.ok)setRecords(r.data);else setListError(r.message);}
    catch{setListError('Cannot load applications. Retry to reconnect to local storage.');}
    finally{setLoading(false);}
  }
  useEffect(()=>{void refresh();},[]);
  useEffect(()=>{const warn=(event:BeforeUnloadEvent)=>{if(dirty||busy){event.preventDefault();event.returnValue='';}};window.addEventListener('beforeunload',warn);return ()=>window.removeEventListener('beforeunload',warn);},[dirty,busy]);
  function navigate(action:()=>void){if(busy)return;if(dirty)setGuard({action});else action();}
  function populate(record:Application|null){
    const input=record?applicationInput.parse(Object.fromEntries(Object.entries(record).filter(([key])=>!['id','createdAt','updatedAt'].includes(key)))):emptyApplication();
    setSelected(record);setDraft(input);setBaseline(JSON.stringify(input));setErrors({});setSaveError('');setNotice('');setOpen(true);
  }
  function field<K extends keyof ApplicationInput>(name:K,value:ApplicationInput[K]){setDraft(old=>({...old,[name]:value}));setSaveError('');}
  const visible=records.filter(r=>filter==='All'||r.status===filter).sort((a,b)=>(a.deadline||'9999-99-99').localeCompare(b.deadline||'9999-99-99')||a.id.localeCompare(b.id));
  async function save(event:FormEvent){
    event.preventDefault();if(busy)return;
    const parsed=applicationInput.safeParse(draft);
    if(!parsed.success){const problems:Record<string,string>={};for(const issue of parsed.error.issues)problems[String(issue.path[0])]=issue.message;setErrors(problems);setSaveError('Review the highlighted fields. Your input is retained.');return;}
    setErrors({});setSaveError('');setBusy(true);
    try{
      const r=selected?await window.applications.update(selected.id,parsed.data):await window.applications.create(parsed.data);
      if(!r.ok){setSaveError(r.message);return;}
      setRecords(old=>[...old.filter(item=>item.id!==r.data.id),r.data]);setSelected(r.data);setDraft(parsed.data);setBaseline(JSON.stringify(parsed.data));setOpen(false);setNotice('Application saved locally.');
    }catch{setSaveError('Could not save. Your input is retained; retry saving.');}
    finally{setBusy(false);}
  }
  async function remove(){
    if(!selected||busy)return;setBusy(true);setDeleteError('');
    try{
      const r=await window.applications.remove(selected.id);
      if(!r.ok){setDeleteError(r.message);return;}
      setRecords(old=>old.filter(item=>item.id!==selected.id));setDeleting(false);setOpen(false);setSelected(null);setBaseline(JSON.stringify(draft));setNotice('Application deleted.');
    }catch{setDeleteError('Deletion failed. The record remains visible. Retry or cancel.');}
    finally{setBusy(false);}
  }
  function error(name:string){return errors[name]?<span id={name+'-error'} className="field-error">{errors[name]}</span>:null;}
  function text(name:'position'|'company'|'location'|'applicationLink'|'positionRequirement'|'jobDescription',label:string,maxLength:number,multiline=false){
    const props={id:name,value:draft[name],maxLength,disabled:busy,required:name==='position'||name==='company','aria-invalid':!!errors[name],'aria-describedby':errors[name]?name+'-error':undefined,onChange:(e:ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>field(name,e.target.value)};
    return <label className={multiline||name==='applicationLink'?'full':''} htmlFor={name}>{label}{props.required&&' *'}{multiline?<textarea {...props} rows={4}/>:<input {...props} type="text"/>}{error(name)}</label>;
  }
  function select(name:'status'|'locationCategory'|'workMode'|'submissionRoute'|'companyType'|'employmentType',label:string,options:readonly string[],optional=true){
    return <label htmlFor={name}>{label}<select id={name} value={draft[name]} disabled={busy} onChange={e=>field(name,e.target.value as ApplicationInput[typeof name])}>{optional&&<option value="">Not specified</option>}{options.map(value=><option key={value}>{value}</option>)}</select>{error(name)}</label>;
  }
  return <><header className="app-header"><div><h1>▣ Applications <span className="count">{records.length}</span></h1><p>Offline desktop mode · Records are stored locally without database encryption.</p></div><button disabled={busy||loading||!!listError} onClick={()=>navigate(()=>populate(null))}>+ Add application</button></header>
    {notice&&<div className="notice" role="status">{notice}<button className="secondary" onClick={()=>setNotice('')} aria-label="Dismiss notification">×</button></div>}
    <main className="workspace"><aside aria-label="Applications list"><div className="filter"><label htmlFor="status-filter">Filter by status<select id="status-filter" value={filter} disabled={busy} onChange={e=>{const value=e.target.value as StatusFilter;navigate(()=>setFilter(value));}}><option value="All">All statuses</option>{statuses.map(s=><option key={s}>{s}</option>)}</select></label></div><div className="sort-hint">Deadline: earliest first (undated last) · {visible.length} shown</div>
    {loading?<p className="empty" role="status">Loading applications…</p>:listError?<div className="empty"><p role="alert">{listError}</p><button onClick={()=>void refresh()}>Retry load</button></div>:records.length===0?<div className="empty"><h2>No applications yet</h2><p>Add your first application to track it offline.</p><button onClick={()=>navigate(()=>populate(null))}>+ Add application</button></div>:visible.length===0?<div className="empty"><h2>No matching applications</h2><button className="secondary" onClick={()=>navigate(()=>setFilter('All'))}>Clear filter</button></div>:<ul className="applications">{visible.map(r=><li key={r.id}><button className={'record '+(open&&selected?.id===r.id?'selected':'')} disabled={busy} aria-current={open&&selected?.id===r.id?'true':undefined} onClick={()=>navigate(()=>populate(r))}><span><strong>{r.position}</strong><small>{r.company}</small></span><span className="row-meta"><span className={'badge status-'+r.status.toLowerCase()}>{r.status}</span><small>{dateLabel(r.deadline)}</small></span></button></li>)}</ul>}
    </aside><section className="inspector" aria-label="Application details">{!open?<div className="empty"><h2>{notice?'Changes saved':'Your applications'}</h2><p>Select an application to edit, or add a new one.</p></div>:<form onSubmit={save} noValidate><div className="form-heading"><div><h2>{selected?'Edit application':'Create application'}</h2><p>Fields marked * are required. Optional fields remain unset.</p></div>{selected&&<button type="button" className="danger secondary" disabled={busy} onClick={()=>{setDeleteError('');setDeleting(true);}}>Delete</button>}</div>
    {saveError&&<div className="alert" role="alert">{saveError}</div>}<fieldset className="form-fields" disabled={busy}><legend className="sr-only">Application details</legend><div className="fields">
      {text('position','Position',200)}{text('company','Company',200)}{select('status','Status *',statuses,false)}{text('location','Location',300)}
      {(['appliedDate','deadline'] as const).map(name=><label key={name} htmlFor={name}>{name==='deadline'?'Deadline':'Applied date'}<input id={name} type="date" value={draft[name]} aria-invalid={!!errors[name]} onChange={e=>field(name,e.target.value)}/>{error(name)}</label>)}
      {select('locationCategory','Location category',locationCategories)}{select('workMode','Work mode',workModes)}{select('submissionRoute','Submission route',submissionRoutes)}{select('companyType','Company type',companyTypes)}{select('employmentType','Employment type',employmentTypes)}
      <fieldset className="languages"><legend>Required languages</legend>{languageOptions.map(language=><label key={language}><input type="checkbox" checked={draft.requiredLanguages.includes(language)} onChange={e=>field('requiredLanguages',e.target.checked?[...draft.requiredLanguages,language]:draft.requiredLanguages.filter(v=>v!==language))}/>{language}</label>)}{error('requiredLanguages')}</fieldset>
      {text('applicationLink','Application link (HTTPS; displayed as text only)',2048)}{text('positionRequirement','Position requirement',30000,true)}{text('jobDescription','Job description',30000,true)}
    </div></fieldset><footer><button type="button" className="secondary" disabled={busy} onClick={()=>navigate(()=>{setOpen(false);setNotice('');})}>Cancel</button><button type="submit" disabled={busy}>{busy?'Saving…':saveError?'Retry save':'Save application'}</button></footer></form>}</section></main>
    {guard&&<Modal title="Discard unsaved changes?" onCancel={()=>setGuard(null)}><p>Your unsaved edits will be lost.</p><div className="actions"><button className="secondary" autoFocus onClick={()=>setGuard(null)}>Keep editing</button><button className="danger" onClick={()=>{const action=guard.action;setGuard(null);setDraft(JSON.parse(baseline) as ApplicationInput);setErrors({});setSaveError('');action();}}>Discard changes</button></div></Modal>}
    {deleting&&selected&&<Modal title="Delete application?" onCancel={()=>{if(!busy)setDeleting(false);}}><p>Delete <strong>{selected.position}</strong> at <strong>{selected.company}</strong>? This cannot be undone. Unsaved edits will also be discarded.</p>{deleteError&&<p className="alert" role="alert">{deleteError}</p>}<div className="actions"><button className="secondary" autoFocus disabled={busy} onClick={()=>setDeleting(false)}>Cancel</button><button className="danger" disabled={busy} onClick={()=>void remove()}>{busy?'Deleting…':deleteError?'Retry delete':'Delete application'}</button></div></Modal>}
  </>;
}
