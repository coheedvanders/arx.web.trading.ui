import type { IResponse } from "@/core/IResponse";
import type { IProcessingResult } from "../core/IProcessingResult";
import createHttp from "./BaseApiService";
import type { ConfirmLoginDTO } from "@/core/dto/login/LoginDTO";
import type { LoginResultResponse } from "@/core/model/LoginResultModel";

export default class LoginService{
    private http

    constructor() {
        this.http = createHttp(import.meta.env.VITE_API_AUTHENTICATION_SERVICE_URI)
    }

    async Confirm(confirmLoginDTO: ConfirmLoginDTO): Promise<IResponse<LoginResultResponse>> {
        try {
            const response = await this.http.post('auth/ogm-confirm', confirmLoginDTO);
            return response.data;
        } catch (error: any) {
            // Check if the error is due to a 401 status
            if (error.response && error.response.status === 401) {
                console.error('Unauthorized: ', error.response.data.message || 'Access denied.');
                // You can handle the 401 scenario here (e.g., show a message, redirect, etc.)
                return error.response.data; // Return the response data for 401 error
            }
            // Re-throw other errors if needed
            throw error;
        }
    }

    static instance(){
        return new LoginService()
    }
}