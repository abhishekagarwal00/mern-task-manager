import axios from 'axios';

// One configured axios instance for the whole app
const api = axios.create({ baseURL: '/api', timeout: 15000 });

// Attach the JWT to every outgoing request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// If the server says the token is invalid/expired, clear it and send the user to login
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const url = err.config?.url || '';
    const isAuthCall = url.startsWith('/auth/login') || url.startsWith('/auth/register');
    if (err.response?.status === 401 && !isAuthCall) {
      localStorage.removeItem('token');
      if (window.location.pathname !== '/login') window.location.assign('/login');
    }
    return Promise.reject(err);
  }
);

export const errorMessage = (err) => {
  if (err.response?.data?.message) return err.response.data.message;
  if (err.response?.status === 429) return 'Too many requests. Please wait a moment and try again.';
  if (err.code === 'ECONNABORTED' || err.message === 'Network Error') return 'Cannot reach the server. Check your connection and try again.';
  return err.message || 'Something went wrong';
};

export default api;
