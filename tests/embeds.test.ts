// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { attachEmbedListener, signPayload, verifySignature } from '../src/index.js';

describe('HMAC signing & verification', () => {
  it('verifies valid sha256= signatures and rejects tampered payloads or wrong secrets', async () => {
    const payload = '{"token":"loc_1","value":25}';
    const secret = 'my_tracking_secret';
    const sig = await signPayload(payload, secret);

    expect(sig).toMatch(/^sha256=[a-f0-9]{64}$/);
    await expect(verifySignature(payload, sig, secret)).resolves.toBe(true);
    await expect(verifySignature(payload, sig.slice('sha256='.length), secret)).resolves.toBe(true);
    await expect(verifySignature('{"token":"loc_1","value":99}', sig, secret)).resolves.toBe(false);
    await expect(verifySignature(payload, sig, 'wrong')).resolves.toBe(false);
    await expect(verifySignature(payload, '', secret)).resolves.toBe(false);
  });
});

describe('attachEmbedListener', () => {
  it('isolates messages by event.source === frame.contentWindow and handles resize/scroll/form events', () => {
    document.body.innerHTML = `
      <iframe id="frame-a"></iframe>
      <iframe id="frame-b"></iframe>
    `;
    const frameA = document.getElementById('frame-a') as HTMLIFrameElement;
    const frameB = document.getElementById('frame-b') as HTMLIFrameElement;
    const winA = {} as Window;
    const winB = {} as Window;

    Object.defineProperty(frameA, 'contentWindow', { value: winA, configurable: true });
    Object.defineProperty(frameB, 'contentWindow', { value: winB, configurable: true });
    frameA.getBoundingClientRect = () =>
      ({ top: -100, bottom: 500, left: 0, right: 800, width: 800, height: 600 } as DOMRect);

    const scrollSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    Object.defineProperty(window, 'scrollY', { value: 300, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;

    const onResize = vi.fn();
    const onFormPageChanged = vi.fn();
    const onFormSubmitted = vi.fn();
    const onScrollToError = vi.fn();
    const onProfileUpdated = vi.fn();

    const detach = attachEmbedListener(frameA, {
      allowedOrigin: 'https://venuefamily.com',
      onResize,
      onFormPageChanged,
      onFormSubmitted,
      onScrollToError,
      onProfileUpdated,
    });

    // Wrong origin -> ignored
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://evil.example',
        source: winA,
        data: { type: 'resize', height: 999 },
      })
    );
    expect(onResize).not.toHaveBeenCalled();

    // Message from frameB -> ignored by frameA's listener (prevents cross-talk!)
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://venuefamily.com',
        source: winB,
        data: { type: 'resize', height: 888 },
      })
    );
    expect(onResize).not.toHaveBeenCalled();
    expect(frameA.style.height).toBe('');

    // Resize from frameA -> applied
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://venuefamily.com',
        source: winA,
        data: { type: 'resize', height: 640 },
      })
    );
    expect(frameA.style.height).toBe('640px');
    expect(onResize).toHaveBeenCalledWith(640);

    // scroll-to-error with top/bottom -> centers error using prefers-reduced-motion ('auto')
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://venuefamily.com',
        source: winA,
        data: { type: 'scroll-to-error', top: 300, bottom: 340 },
      })
    );
    expect(onScrollToError).toHaveBeenCalledTimes(1);
    expect(scrollSpy).toHaveBeenLastCalledWith({ top: 120, behavior: 'auto' });

    // form-page-changed when form top is above viewport (onScreen=-100, data.top=20 -> -80 < 0)
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://venuefamily.com',
        source: winA,
        data: { type: 'form-page-changed', slug: 'intake', formId: 4, page: 2, pages: 3, top: 20 },
      })
    );
    expect(onFormPageChanged).toHaveBeenCalledTimes(1);
    expect(scrollSpy).toHaveBeenLastCalledWith({ top: 196, behavior: 'auto' });

    // form-submitted & profile-updated
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://venuefamily.com',
        source: winA,
        data: { type: 'form-submitted', slug: 'intake', formId: 4, submissionId: 12 },
      })
    );
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://venuefamily.com',
        source: winA,
        data: { type: 'profile-updated' },
      })
    );
    expect(onFormSubmitted).toHaveBeenCalledTimes(1);
    expect(onProfileUpdated).toHaveBeenCalledTimes(1);

    detach();
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://venuefamily.com',
        source: winA,
        data: { type: 'resize', height: 100 },
      })
    );
    expect(frameA.style.height).toBe('640px');
    scrollSpy.mockRestore();
  });
});
