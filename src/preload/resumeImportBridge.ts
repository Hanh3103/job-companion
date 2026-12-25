import { ipcRenderer } from 'electron';
import {
  resumeImportChannel,
  type ResumeImportApi,
} from '../shared/contracts/resumeImport';

export function createResumeImportBridge(): ResumeImportApi {
  return { choosePdf: () => ipcRenderer.invoke(resumeImportChannel) };
}
