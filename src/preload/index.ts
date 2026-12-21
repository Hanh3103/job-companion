import { contextBridge } from 'electron';
import { demoRendererFlag } from '../shared/contracts/demoMode';
import { createActivityBridge } from './activityBridge';
import { createApplicationBridge } from './applicationBridge';
import { createCvBridge } from './cvBridge';
import { createResumeFilesBridge } from './resumeFilesBridge';
import { createResumeProgressBridge } from './resumeProgressBridge';

contextBridge.exposeInMainWorld('applications', Object.freeze(createApplicationBridge()));
contextBridge.exposeInMainWorld('activity', Object.freeze(createActivityBridge()));
contextBridge.exposeInMainWorld('cv', Object.freeze(createCvBridge()));
contextBridge.exposeInMainWorld('isDemoMode', process.argv.includes(demoRendererFlag));
contextBridge.exposeInMainWorld('resumeFiles', Object.freeze(createResumeFilesBridge()));
contextBridge.exposeInMainWorld('resumeProgress', Object.freeze(createResumeProgressBridge()));
