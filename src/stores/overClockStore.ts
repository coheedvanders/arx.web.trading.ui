import { OverClockClient, TriggerOverClockDTO } from "@/services/AdaptiveEntityServiceCortex";
import httpClient from "@/services/AxiosClient";
import { CommonHelperUtility } from "@/utility/CommonHelperUtility";
import { defineStore } from "pinia";

const overClockClient = new OverClockClient(import.meta.env.VITE_API_METADATA_ADAPTIVE_CORTEX_SERVICE_URI, httpClient);

export const useOverClockStore = defineStore('over-clock-store', () => {

    // --- State ---

    // --- Actions ----
    function triggerAndStreamOverClock(mekanismCog:string, data:any, callback:any){
        const socket = new WebSocket(import.meta.env.VITE_WEB_SOCKET_URI);

        socket.onopen = async () => {
            console.log("✅ Connected to WebSocket");

            // create task upfront
            const triggerOverClockDTO = new TriggerOverClockDTO();
            triggerOverClockDTO.userId = 0;
            triggerOverClockDTO.taskId = CommonHelperUtility.generateGuid();
            triggerOverClockDTO.mekanismCog = mekanismCog;
            triggerOverClockDTO.data = data;

            // bind the connection first
            const message = {
                action: "bindconnection",
                UserId: 0,
                TaskId: triggerOverClockDTO.taskId,
                Operation: mekanismCog,
                EnvironmentKey: localStorage.getItem("environmentKey")
            };

            socket.send(JSON.stringify(message));

            console.log("🔗 Sent bindconnection for task:", triggerOverClockDTO.taskId);

            // now trigger the overclock after bind
            try {
                const res = await overClockClient.triggerOverClock(triggerOverClockDTO);
                if (res?.isSuccess) {
                    console.log("🚀 Overclock triggered with taskId:", triggerOverClockDTO.taskId);
                } else {
                    console.error("❌ Failed to trigger overclock:", res);
                }
            } catch (err) {
                console.error("⚠️ Error triggering overclock", err);
            }
        };

        socket.onmessage = (event: MessageEvent) => {
            console.log("📩 Message from server:", event.data);

            var data = JSON.parse(event.data)
            callback(data);

            if (data.status && data.status === "OVERCLOCK_COMPLETED") {
                console.log("✅ Task completed, closing WebSocket...");
                socket.close(1000, "Task completed"); 
                // 1000 = normal closure code
            }
        };

        socket.onclose = (event: CloseEvent) => {
            console.log("❌ Disconnected", event);
        };

        socket.onerror = (error: Event) => {
            console.error("⚠️ WebSocket error", error);
        };
    };

    return ({
        triggerAndStreamOverClock
    })
});
    