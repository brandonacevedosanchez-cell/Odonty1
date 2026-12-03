process.env.VITE_API_URL ||= 'http://api.test';
// Las pruebas de apiClient simulan el modo de compatibilidad con tokens en el JSON.
process.env.VITE_AUTH_TOKENS_IN_BODY ||= 'true';
