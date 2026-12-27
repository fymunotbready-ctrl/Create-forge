export interface ApiError {
  error?: string;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const isForm = typeof FormData !== 'undefined' && init.body instanceof FormData;
  const headers = new Headers(init.headers);
  if (init.body && !isForm && !headers.has('content-type')) headers.set('content-type', 'application/json');
  const res = await fetch(path, { credentials: 'same-origin', ...init, headers });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* not json */
  }
  if (!res.ok) {
    const msg = (data as ApiError | null)?.error;
    throw new Error(msg || (res.status === 401 ? 'Sign in required' : 'Something went wrong. Try again.'));
  }
  return data as T;
}

/** Upload with progress (fetch has no upload progress). */
export function apiUpload<T>(path: string, form: FormData, onProgress?: (pct: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', path);
    xhr.withCredentials = true;
    xhr.responseType = 'json';
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      const data = xhr.response as T & ApiError;
      if (xhr.status >= 200 && xhr.status < 300) {
        if (onProgress) onProgress(100);
        resolve(data);
      } else {
        reject(new Error(data?.error || (xhr.status === 401 ? 'Sign in required' : 'Upload failed. Try again.')));
      }
    };
    xhr.onerror = () => reject(new Error('Network error. Check your connection and try again.'));
    xhr.send(form);
  });
}

export const SIGN_IN_URL = (returnTo = '/') =>
  `/auth/freebuff/signin?returnTo=${encodeURIComponent(returnTo)}`;

/** Sign out is a same-origin form POST: the server ends the session. */
export function signOutEverywhere() {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = '/auth/freebuff/signout';
  form.style.display = 'none';
  const input = document.createElement('input');
  input.type = 'hidden';
  input.name = 'returnTo';
  input.value = '/';
  form.appendChild(input);
  document.body.appendChild(form);
  form.submit();
}
