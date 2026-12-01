import { downloadText } from './download';

describe('downloadText', () => {
  it('clicks a temporary link carrying the filename, then cleans up', () => {
    const revoke = vi.fn();
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: revoke });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    downloadText('{}', 'wf.workflow.json');

    const link = click.mock.contexts[0] as HTMLAnchorElement;
    expect(link.download).toBe('wf.workflow.json');
    expect(link.href).toBe('blob:x');
    expect(document.body.querySelector('a')).toBeNull();
    expect(revoke).toHaveBeenCalledWith('blob:x');
    click.mockRestore();
    vi.unstubAllGlobals();
  });
});
