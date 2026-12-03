import { api } from './api';

/** POST /auth/signup → { owner, token } */
export const signup = async ({ name, email, password }) => {
  const { data } = await api.post('/auth/signup', { name, email, password });
  return data.data;
};

/** POST /auth/login → { owner, token } */
export const login = async ({ email, password }) => {
  const { data } = await api.post('/auth/login', { email, password });
  return data.data;
};

/** GET /auth/me → owner */
export const fetchMe = async () => {
  const { data } = await api.get('/auth/me');
  return data.data.owner;
};
