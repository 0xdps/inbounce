import type { Logger } from 'pino';
import type {
  IAppRepository,
  ISchemaRepository,
  ISubmissionRepository,
  ITableManager,
} from '../repositories/interfaces.js';
import type { createAuth } from './middleware/auth.js';

export interface RouteServices {
  appRepository: IAppRepository;
  schemaRepository: ISchemaRepository;
  submissionRepository: ISubmissionRepository;
  tableManager?: ITableManager;
  auth: ReturnType<typeof createAuth>;
  logger: Pick<Logger, 'info' | 'warn' | 'error'>;
  cacheInbound: boolean;
  atomicSubmissionChecks?: boolean;
  debugInbound: boolean;
  background?: (work: Promise<void>) => void;
}
