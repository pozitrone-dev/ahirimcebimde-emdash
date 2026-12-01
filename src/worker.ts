import handler, {
	createScheduledHandler,
	EmDashRoom,
	EmDashRoomSite,
	PluginBridge,
} from "@emdash-cms/cloudflare/worker";
import { readKey, verificationResponse } from "./lib/indexnow.mjs";

export { EmDashRoom, EmDashRoomSite, PluginBridge };

export default {
	...handler,
	fetch(request, env, ctx) {
		return verificationResponse(request, readKey()) ?? handler.fetch(request, env, ctx);
	},
	scheduled: createScheduledHandler(),
} satisfies ExportedHandler;
