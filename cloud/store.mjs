export class Records{
 constructor(db){this.db=db;}
 async get(kind,id){const row=await this.db.prepare('SELECT data,revision FROM qala_records WHERE kind=? AND id=?').bind(kind,id).first();return row?{...JSON.parse(row.data),_revision:row.revision}:null;}
 async all(kind){const r=await this.db.prepare('SELECT data,revision FROM qala_records WHERE kind=? ORDER BY id').bind(kind).all();return r.results.map(row=>({...JSON.parse(row.data),_revision:row.revision}));}
 statement(kind,value,insertOnly=false){const{_revision,...record}=value;return this.db.prepare(insertOnly?'INSERT OR IGNORE INTO qala_records(kind,id,data,revision) VALUES(?,?,?,0)':'INSERT INTO qala_records(kind,id,data,revision) VALUES(?,?,?,0) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data,revision=qala_records.revision+1').bind(kind,String(record.id),JSON.stringify(record));}
 async put(kind,value){await this.statement(kind,value).run();return value;}
 async update(kind,value){const{_revision,...record}=value;const result=await this.db.prepare('UPDATE qala_records SET data=?,revision=revision+1 WHERE kind=? AND id=? AND revision=?').bind(JSON.stringify(record),kind,String(record.id),_revision).run();if(result.meta.changes!==1){const e=Error('Запись уже изменена другим сотрудником. Обновите страницу и повторите.');e.status=409;throw e;}return record;}
 async remove(kind,id){await this.db.prepare('DELETE FROM qala_records WHERE kind=? AND id=?').bind(kind,id).run();}
}
