export interface LoginResultResponse {
    message: string;
    authToken: string;
    confirmationToken: string;
    logoutToken: string;
}