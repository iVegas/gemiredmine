import type { Plugin } from '../shared/plugins';
import { activityTracking } from '../plugins/activity-tracking';

/** The plugins that come with the app. Each one is off until the user turns it on for a server. */
export const PLUGINS: readonly Plugin[] = [activityTracking];
