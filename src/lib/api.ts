import type {
  HealthProfile,
  MedicalReport,
  SmartRecommendation,
  UserAccount,
} from '../shared/types';

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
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

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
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

async function optimizeImageForUpload(file: File): Promise<File> {
  const isImage = file.type.startsWith('image/') || /\.(png|jpg|jpeg|bmp)$/i.test(file.name);
  if (!isImage || file.size <= 3.2 * 1024 * 1024) return file;

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const maxDim = 2200;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob) {
              resolve(file);
              return;
            }
            const nextName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
            resolve(new File([blob], nextName, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          0.9
        );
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
        try {
          if (xhr.status === 413) {
            reject(
              new Error(
                'Uploaded file exceeds the serverless request size limit (~4.5 MB). Please compress the file or upload a PNG/JPG page image.'
              )
            );
            return;
          }
          const parsed = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) {
            onProgress?.(100);
            resolve(parsed);
          } else {
            reject(new Error(parsed.error || `Upload failed (${xhr.status})`));
          }
        } catch {
          reject(new Error(`Invalid server response during report analysis (HTTP ${xhr.status}).`));
        }
      };

      xhr.onerror = () => reject(new Error('Network error while uploading medical report.'));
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
