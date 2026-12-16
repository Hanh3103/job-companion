import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { applicationInput,type Application,type ApplicationInput,type StatusFilter } from '../shared/application';
export class ApplicationRepository {
  private db:DatabaseSync;
  constructor(filename:string) {
    this.db=new DatabaseSync(filename);
    this.db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;');
    const version=this.db.prepare('PRAGMA user_version').get() as {user_version:number};
    if(version.user_version>1) throw new Error('Unsupported database version');
    if(version.user_version===0){
      this.db.exec('BEGIN IMMEDIATE');
      try{this.db.exec('CREATE TABLE applications(id TEXT PRIMARY KEY,data TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL); PRAGMA user_version=1; COMMIT;');}
      catch(error){this.db.exec('ROLLBACK');throw error;}
    }
  }
  private decode(row:unknown):Application{
    const r=row as {id:string;data:string;created_at:string;updated_at:string};
    return {...applicationInput.parse(JSON.parse(r.data)),id:r.id,createdAt:r.created_at,updatedAt:r.updated_at};
  }
  list(filter:StatusFilter):Application[]{
    return this.db.prepare('SELECT * FROM applications').all().map(r=>this.decode(r)).filter(r=>filter==='All'||r.status===filter).sort((a,b)=>(a.deadline||'9999-99-99').localeCompare(b.deadline||'9999-99-99')||a.id.localeCompare(b.id));
  }
  create(input:ApplicationInput):Application{
    const now=new Date().toISOString(),id=randomUUID();
    this.db.prepare('INSERT INTO applications(id,data,created_at,updated_at) VALUES(?,?,?,?)').run(id,JSON.stringify(input),now,now);
    return {...input,id,createdAt:now,updatedAt:now};
  }
  update(id:string,input:ApplicationInput):Application|null{
    const row=this.db.prepare('SELECT * FROM applications WHERE id=?').get(id);
    if(!row)return null;
    const old=this.decode(row),now=new Date().toISOString();
    this.db.prepare('UPDATE applications SET data=?,updated_at=? WHERE id=?').run(JSON.stringify(input),now,id);
    return {...input,id,createdAt:old.createdAt,updatedAt:now};
  }
  remove(id:string):boolean{return Number(this.db.prepare('DELETE FROM applications WHERE id=?').run(id).changes)===1;}
  close(){this.db.close();}
}
