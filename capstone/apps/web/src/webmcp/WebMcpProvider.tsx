import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../auth/authContext';
import { fetchJson } from '../lib/apiClient';
import { DOSSIERS_URL } from '../lib/dossierApi';
import { PETITIONS_URL, signPetition } from '../lib/petitionApi';
import { usePulseDispatch } from '../state/pulseContext';
import { DossierListSchema, PetitionListSchema } from '../types/contracts';
import { ConsentDialog } from './ConsentDialog';
import { consentBroker, requestConsent } from './consentBroker';
import { getModelContext } from './modelContext';
import { createPulseTools } from './tools';
import { WebMcpContext, type WebMcpValue } from './webMcpContext';

/**
 * Đăng ký tool WebMCP với trình duyệt + cung cấp danh sách tool cho trang /agent.
 * Đặt trong RootLayout (bên trong router) để tool navigate_to dùng được useNavigate.
 */
export function WebMcpProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const dispatch = usePulseDispatch();
  const auth = useAuth();

  // Tool được tạo 1 lần; trạng thái đăng nhập đọc qua ref lúc tool CHẠY (không đăng ký lại mỗi lần đổi).
  const authRef = useRef(auth);
  useEffect(() => {
    authRef.current = auth;
  });

  const tools = useMemo(
    () =>
      createPulseTools({
        fetchDossiers: (signal) => fetchJson(DOSSIERS_URL, DossierListSchema, { signal }),
        fetchPetitions: (signal) => fetchJson(PETITIONS_URL, PetitionListSchema, { signal }),
        async signPetition(petitionId) {
          const updated = await signPetition(petitionId, await authRef.current.getIdToken());
          dispatch({ type: 'petition/signed', petitionId });
          dispatch({ type: 'announce', message: `Đã ký petition "${updated.title}" theo yêu cầu bạn vừa duyệt.` });
          return updated;
        },
        isSignedIn: () => authRef.current.status === 'signedIn',
        userLabel: () => authRef.current.user?.email ?? 'tài khoản hiện tại',
        navigate: (path) => {
          void navigate(path);
        },
        confirm: (prompt, client) => requestConsent(consentBroker, prompt, client),
      }),
    [navigate, dispatch],
  );

  useEffect(() => {
    const modelContext = getModelContext();
    if (!modelContext) return;

    const controller = new AbortController();
    for (const tool of tools) {
      Promise.resolve(
        modelContext.registerTool(
          {
            name: tool.name,
            title: tool.title,
            description: tool.description,
            inputSchema: tool.inputSchema,
            annotations: tool.annotations,
            execute: (input, client) => tool.execute(input, client),
          },
          { signal: controller.signal },
        ),
      ).catch((error: unknown) => console.warn(`[webmcp] could not register ${tool.name}`, error));
    }

    return () => {
      controller.abort(); // spec mới: huỷ đăng ký qua signal
      for (const tool of tools) {
        try {
          modelContext.unregisterTool?.(tool.name); // spec cũ
        } catch {
          // đã gỡ qua signal
        }
      }
    };
  }, [tools]);

  const value = useMemo<WebMcpValue>(() => ({ tools, supported: getModelContext() !== null }), [tools]);

  return (
    <WebMcpContext value={value}>
      {children}
      <ConsentDialog />
    </WebMcpContext>
  );
}