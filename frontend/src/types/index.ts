export interface User {
  id?: string;
  google_account_id?: string;
  email: string;
  name: string;
  picture: string;
}

export interface AuthResponse {
  success: boolean;
  user: User;
}
