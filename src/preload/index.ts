import {contextBridge,ipcRenderer} from 'electron';
import type {ApplicationApi} from '../shared/application';
const api:ApplicationApi={list:filter=>ipcRenderer.invoke('applications:list',filter),create:input=>ipcRenderer.invoke('applications:create',input),update:(id,input)=>ipcRenderer.invoke('applications:update',{id,input}),remove:id=>ipcRenderer.invoke('applications:remove',id)};
contextBridge.exposeInMainWorld('applications',Object.freeze(api));
