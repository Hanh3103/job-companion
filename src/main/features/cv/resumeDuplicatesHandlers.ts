import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import {
  duplicateCleanupRequest,
  duplicateCleanupResult,
  duplicateScanResult,
  resumeDuplicatesChannels as channels,
} from '../../../shared/contracts/resumeDuplicates';
import { registerTrustedHandler, type SenderValidator } from '../../infrastructure/ipc/registerTrustedHandler';
import { deleteUnusedDuplicateMasters, scanDuplicateMasters } from './resumeDuplicatesRepository';

export function registerResumeDuplicatesHandlers(database: DatabaseSync, trusted: SenderValidator): () => void {
  const disposers = [
    registerTrustedHandler(channels.scan, z.undefined(), trusted, () =>
      duplicateScanResult.parse(scanDuplicateMasters(database))),
    registerTrustedHandler(channels.deleteUnused, duplicateCleanupRequest, trusted, input =>
      duplicateCleanupResult.parse(deleteUnusedDuplicateMasters(database, input))),
  ];
  return () => {
    for (const dispose of disposers) dispose();
  };
}
