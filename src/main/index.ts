import { app,BrowserWindow,dialog,ipcMain,session,type IpcMainInvokeEvent } from 'electron';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { applicationInput,statuses,type Result } from '../shared/application';
import { ApplicationRepository } from './applicationRepository';
let window:BrowserWindow|null=null;
let repository:ApplicationRepository;
const filter=z.union([z.literal('All'),z.enum(statuses)]),id=z.string().uuid();
function expectedUrl(){return pathToFileURL(path.join(__dirname,'../renderer/index.html')).href;}
function respond<T>(event:IpcMainInvokeEvent,operation:()=>T):Result<T>{
  if(!window||event.sender!==window.webContents||event.senderFrame!==window.webContents.mainFrame||event.senderFrame.url!==expectedUrl())return {ok:false,code:'DENIED',message:'Request not allowed.'};
  try{return {ok:true,data:operation()};}
  catch(error){return error instanceof z.ZodError?{ok:false,code:'VALIDATION',message:'Some values are invalid. Review the form.'}:{ok:false,code:'STORAGE',message:'Local storage operation failed. Your edits are retained. Retry or cancel.'};}
}
function registerHandlers(){
  ipcMain.handle('applications:list',(e,v:unknown)=>respond(e,()=>repository.list(filter.parse(v))));
  ipcMain.handle('applications:create',(e,v:unknown)=>respond(e,()=>repository.create(applicationInput.parse(v))));
  ipcMain.handle('applications:update',(e,v:unknown)=>{
    const result=respond(e,()=>{const p=z.object({id,input:applicationInput}).strict().parse(v);return repository.update(p.id,p.input);});
    return result.ok&&!result.data?{ok:false,code:'NOT_FOUND',message:'This application no longer exists. Your edits are retained.'}:result;
  });
  ipcMain.handle('applications:remove',(e,v:unknown)=>{
    const result=respond(e,()=>repository.remove(id.parse(v)));
    return result.ok?result.data?{ok:true,data:null}:{ok:false,code:'NOT_FOUND',message:'This application no longer exists.'}:result;
  });
}
function createWindow(){
  window=new BrowserWindow({width:1180,height:850,minWidth:640,minHeight:560,backgroundColor:'#f8f9fb',webPreferences:{preload:path.join(__dirname,'preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true}});
  window.removeMenu();
  window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  window.webContents.on('will-navigate',event=>event.preventDefault());
  window.webContents.on('will-prevent-unload',event=>{
    if(!window)return;
    const response=dialog.showMessageBoxSync(window,{type:'warning',buttons:['Keep editing','Discard and close'],defaultId:0,cancelId:0,title:'Unsaved changes',message:'Close this application?',detail:'Unsaved edits will be discarded. Avoid closing while a save is in progress.'});
    if(response===1)event.preventDefault();
  });
  window.webContents.on('will-attach-webview',event=>event.preventDefault());
  window.on('closed',()=>{window=null;});
  void window.loadFile(path.join(__dirname,'../renderer/index.html'));
}
if(!app.requestSingleInstanceLock())app.quit();
else{
  app.on('second-instance',()=>{if(window){if(window.isMinimized())window.restore();window.focus();}});
  app.whenReady().then(()=>{
    session.defaultSession.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
    session.defaultSession.setPermissionCheckHandler(()=>false);
    session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(_details,callback)=>callback({cancel:true}));
    try{repository=new ApplicationRepository(path.join(app.getPath('userData'),'applications.sqlite'));registerHandlers();createWindow();}
    catch{dialog.showErrorBox('Cannot open local storage','The database could not be opened. No reset was performed. Check disk access and available space.');app.quit();}
  });
  app.on('window-all-closed',()=>app.quit());
  app.on('will-quit',()=>repository?.close());
}
