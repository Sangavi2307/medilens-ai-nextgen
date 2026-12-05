import type {
  HealthProfile,
  MedicalReport,
  SmartRecommendation,
  UserAccount,
} from '../shared/types';

const SESSION_TOKEN_STORAGE_KEY = 'medilens_bearer_token';

function readStoredToken(): string | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage.getItem(SESSION_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restriction
  }
  return null;
}

let inMemoryToken: string | null = readStoredToken();

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      if (token) {
        window.sessionStorage.setItem(SESSION_TOKEN_STORAGE_KEY, token);
      } else {
        window.sessionStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
      }
    }
  } catch {
    // Ignore storage restriction
  }
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'MediLens');
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const rawText = await response.text().catch(() => '');
  let data: Record<string, unknown> = {};
  try {
    data = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
  } catch {
    data = {};
  }

  if (!response.ok) {
    if (
      response.status === 504 ||
      response.status === 502 ||
      response.status === 408 ||
      /FUNCTION_INVOCATION_TIMEOUT|gateway timeout|timed out/i.test(rawText)
    ) {
      throw new Error(
        typeof data.error === 'string' && data.error
          ? data.error
          : 'The request timed out. Please try again.'
      );
    }
    throw new Error(
      typeof data.error === 'string' && data.error
        ? data.error
        : `Request failed (${response.status})`
    );
  }
  return data as T;
}

export async function convertBmpToPngBase64(file: File): Promise<string | null> {
  const isBmp =
    file.type.toLowerCase().includes('bmp') || file.name.toLowerCase().endsWith('.bmp');
  if (!isBmp) return null;

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const pngDataUrl = canvas.toDataURL('image/png');
        URL.revokeObjectURL(objectUrl);
        resolve(pngDataUrl);
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(null);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(null);
    };
    img.src = objectUrl;
  });
}

async function canvasToJpegBlob(
  img: HTMLImageElement,
  maxDim: number,
  quality: number
): Promise<Blob | null> {
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality);
  });
}

async function optimizeImageForUpload(file: File): Promise<File> {
  const isImage = file.type.startsWith('image/') || /\.(png|jpg|jpeg|bmp)$/i.test(file.name);
  if (!isImage) return file;

  const isBmp =
    file.type.toLowerCase().includes('bmp') || file.name.toLowerCase().endsWith('.bmp');
  const MAX_TARGET_BYTES = 950 * 1024; // Strictly < 1 MB

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = async () => {
      try {
        const needsResize = Math.max(img.width, img.height) > 1400;
        if (!isBmp && !needsResize && file.size <= 350 * 1024) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }

        const passes: Array<[number, number]> = [
          [1400, 0.78],
          [1200, 0.68],
          [1000, 0.58],
        ];

        let chosenBlob: Blob | null = null;
        for (const [dim, q] of passes) {
          const blob = await canvasToJpegBlob(img, dim, q);
          if (!blob) break;
          chosenBlob = blob;
          if (blob.size <= MAX_TARGET_BYTES) break;
        }

        URL.revokeObjectURL(objectUrl);
        if (!chosenBlob) {
          resolve(file);
          return;
        }
        if (!isBmp && file.size <= MAX_TARGET_BYTES && chosenBlob.size >= file.size && !needsResize) {
          resolve(file);
          return;
        }
        const nextName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
        resolve(new File([chosenBlob], nextName, { type: 'image/jpeg' }));
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export const api = {
  async me(): Promise<{ user: UserAccount; profile: HealthProfile | null; token: string }> {
    const res = await apiFetch<{ user: UserAccount; profile: HealthProfile | null; token: string }>(
      '/api/auth/me'
    );
    setAuthToken(res.token);
    return res;
  },

  async register(payload: { email: string; password: string; fullName?: string }) {
    const res = await apiFetch<{
      user: UserAccount;
      profile: HealthProfile | null;
      token: string;
      recoveryCode: string;
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(res.token);
    return res;
  },

  async login(payload: { email: string; password: string }) {
    const res = await apiFetch<{
      user: UserAccount;
      profile: HealthProfile | null;
      token: string;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(res.token);
    return res;
  },

  async guestLogin() {
    const res = await apiFetch<{
      user: UserAccount;
      profile: HealthProfile | null;
      token: string;
    }>('/api/auth/guest', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    setAuthToken(res.token);
    return res;
  },

  async resetPassword(payload: { email: string; recoveryCode: string; newPassword: string }) {
    return apiFetch<{ message: string; newRecoveryCode: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async regenerateRecoveryCode() {
    return apiFetch<{ recoveryCode: string }>('/api/auth/regenerate-recovery-code', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async logout() {
    await apiFetch('/api/auth/logout', { method: 'POST', body: JSON.stringify({}) });
    setAuthToken(null);
  },

  async deleteAccount() {
    await apiFetch('/api/auth/account', { method: 'DELETE' });
    setAuthToken(null);
  },

  async updateProfile(profile: Partial<HealthProfile>) {
    return apiFetch<{ profile: HealthProfile }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(profile),
    });
  },

  async getReports() {
    return apiFetch<{ reports: MedicalReport[] }>('/api/reports');
  },

  async analyzeReport(
    file: File,
    reportDate: string,
    onProgress?: (pct: number) => void
  ): Promise<{ report: MedicalReport }> {
    const optimizedFile = await optimizeImageForUpload(file);
    const isPdf =
      optimizedFile.type.toLowerCase() === 'application/pdf' ||
      optimizedFile.name.toLowerCase().endsWith('.pdf');
    if (
      isPdf &&
      optimizedFile.size > 4.2 * 1024 * 1024 &&
      typeof window !== 'undefined' &&
      window.location.hostname.endsWith('.vercel.app')
    ) {
      throw new Error(
        'On Vercel serverless hosting, PDF uploads are capped around 4.2 MB per request. Please compress the PDF or upload page images (PNG/JPG).'
      );
    }

    const normalizedPng = await convertBmpToPngBase64(optimizedFile);
    const formData = new FormData();
    formData.append('file', optimizedFile);
    if (reportDate) formData.append('reportDate', reportDate);
    if (normalizedPng) formData.append('normalizedPngBase64', normalizedPng);

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/reports/analyze', true);
      xhr.timeout = 58000;
      xhr.withCredentials = true;
      xhr.setRequestHeader('X-Requested-With', 'MediLens');
      if (inMemoryToken) {
        xhr.setRequestHeader('Authorization', `Bearer ${inMemoryToken}`);
      }

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && onProgress) {
          const uploadPct = Math.min(60, Math.round((evt.loaded / evt.total) * 60));
          onProgress(uploadPct);
        }
      };

      xhr.onload = () => {
        const rawText = xhr.responseText || '';
        let parsed: Record<string, unknown> = {};
        try {
          parsed = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
        } catch {
          parsed = {};
        }

        if (xhr.status === 413) {
          reject(
            new Error(
              'Uploaded file exceeds the serverless request size limit (~4.5 MB). Please compress the file or upload a PNG/JPG page image.'
            )
          );
          return;
        }

        if (
          xhr.status === 504 ||
          xhr.status === 502 ||
          xhr.status === 408 ||
          /FUNCTION_INVOCATION_TIMEOUT|gateway timeout|timed out/i.test(rawText)
        ) {
          reject(
            new Error(
              typeof parsed.error === 'string' && parsed.error
                ? parsed.error
                : 'Report analysis timed out. Please try again.'
            )
          );
          return;
        }

        if (xhr.status >= 200 && xhr.status < 300) {
          if (typeof parsed.sessionToken === 'string' && parsed.sessionToken) {
            setAuthToken(parsed.sessionToken);
          }
          onProgress?.(100);
          resolve(parsed as unknown as { report: MedicalReport });
        } else {
          reject(
            new Error(
              typeof parsed.error === 'string' && parsed.error
                ? parsed.error
                : `Upload failed (${xhr.status}). Please try again.`
            )
          );
        }
      };

      xhr.ontimeout = () =>
        reject(new Error('Report analysis timed out. Please try again.'));
      xhr.onerror = () =>
        reject(new Error('Network error while uploading medical report. Please try again.'));
      xhr.send(formData);
    });
  },

  async updateRawText(reportId: string, rawText: string) {
    return apiFetch<{ ok: boolean }>(`/api/reports/${reportId}/raw-text`, {
      method: 'PATCH',
      body: JSON.stringify({ rawText }),
    });
  },

  async deleteReport(reportId: string) {
    return apiFetch<{ ok: boolean }>(`/api/reports/${reportId}`, {
      method: 'DELETE',
    });
  },

  async getRecommendations() {
    return apiFetch<{ recommendations: SmartRecommendation[] }>('/api/recommendations');
  },

  async generateRecommendations(symptoms: string) {
    return apiFetch<{ recommendations: SmartRecommendation[] }>('/api/recommendations/generate', {
      method: 'POST',
      body: JSON.stringify({ symptoms }),
    });
  },

  async toggleSaveRecommendation(id: string, saved: boolean) {
    return apiFetch<{ ok: boolean; saved: boolean }>(`/api/recommendations/${id}/toggle-save`, {
      method: 'PATCH',
      body: JSON.stringify({ saved }),
    });
  },

  async deleteRecommendation(id: string) {
    return apiFetch<{ ok: boolean }>(`/api/recommendations/${id}`, {
      method: 'DELETE',
    });
  },
};
