import { SetMetadata } from '@nestjs/common';

export const ADMIN_PORTAL_KEY = 'adminPortal';
export const AdminPortal = () => SetMetadata(ADMIN_PORTAL_KEY, true);
