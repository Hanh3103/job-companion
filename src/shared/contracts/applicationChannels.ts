// Keep this module free of schemas and Node imports: it is bundled into the sandboxed preload.
export const applicationChannels = {
  list: 'applications:list',
  create: 'applications:create',
  update: 'applications:update',
  remove: 'applications:remove',
} as const;
