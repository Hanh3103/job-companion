import { contextBridge } from 'electron';
import { createApplicationBridge } from './applicationBridge';

contextBridge.exposeInMainWorld('applications', Object.freeze(createApplicationBridge()));
