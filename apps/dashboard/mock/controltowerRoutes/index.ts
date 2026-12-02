// Route registration is a side effect of importing each module, so the import order is the match order.
import './templates';
import './interviews';
import './specs';

export { controltowerRoutes, type Route } from './router';
