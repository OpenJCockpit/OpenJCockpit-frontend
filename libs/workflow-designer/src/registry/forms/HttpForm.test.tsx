import { fireEvent, render, screen } from '@testing-library/react';

import { HttpForm } from './HttpForm';

const base = {
  method: 'GET',
  url: 'https://x',
  headers: { Accept: 'json' },
  body: '',
  auth: { type: 'none' },
};
const setup = (c: Record<string, unknown> = base) => {
  const onChange = vi.fn();
  render(<HttpForm nodeId="n" config={structuredClone(c)} issues={[]} onChange={onChange} />);
  return onChange;
};

describe('HttpForm', () => {
  it('edits the method and url', () => {
    const onChange = setup();
    fireEvent.change(screen.getByLabelText('Method'), { target: { value: 'POST' } });
    expect(onChange).toHaveBeenCalledWith({ method: 'POST' });
    fireEvent.change(screen.getByLabelText('URL'), { target: { value: '{{$vars.api_base}}' } });
    expect(onChange).toHaveBeenCalledWith({ url: '{{$vars.api_base}}' });
  });

  it('edits headers via the key/value list', () => {
    const onChange = setup();
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: '{{x}}' } });
    expect(onChange).toHaveBeenCalledWith({ headers: { Accept: '{{x}}' } });
  });

  it('shows bearer fields only for bearer auth, and includes them in the patch', () => {
    const onChange = setup();
    expect(screen.queryByLabelText('Token ref')).toBeNull();
    fireEvent.change(screen.getByLabelText('Auth'), { target: { value: 'bearer' } });
    expect(onChange).toHaveBeenCalledWith({ auth: { type: 'bearer', tokenRef: '' } });
  });

  it('shows basic fields for basic auth', () => {
    const onChange = setup({
      ...base,
      auth: { type: 'basic', usernameRef: 'u', passwordRef: 'p' },
    });
    fireEvent.change(screen.getByLabelText('Username ref'), { target: { value: 'u2' } });
    expect(onChange).toHaveBeenCalledWith({
      auth: { type: 'basic', usernameRef: 'u2', passwordRef: 'p' },
    });
  });

  it('edits the timeout', () => {
    const onChange = setup();
    fireEvent.change(screen.getByLabelText('Timeout (ms)'), { target: { value: '5000' } });
    expect(onChange).toHaveBeenCalledWith({ timeoutMs: 5000 });
  });
});
