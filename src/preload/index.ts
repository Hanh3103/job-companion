import { contextBridge } from 'electron';
import { createApplicationBridge } from './applicationBridge';
import { createActivityBridge } from './activityBridge';

contextBridge.exposeInMainWorld('applications', Object.freeze(createApplicationBridge()));
contextBridge.exposeInMainWorld('activity', Object.freeze(createActivityBridge()));
