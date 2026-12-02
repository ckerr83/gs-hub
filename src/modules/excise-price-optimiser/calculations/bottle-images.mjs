export const validImageKey=key=>typeof key==='string'&&/^[a-f0-9-]{36}\.(webp|png|jpg)$/.test(key);
