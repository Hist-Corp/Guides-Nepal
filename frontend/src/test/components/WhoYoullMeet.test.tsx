import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '../../test/utils';
import { WhoYoullMeet } from '../../components/common/WhoYoullMeet';

const AGENCY = {
  id: 62,
  name: 'Himalayan Trails Collective',
  image: '/agency.jpg',
  city: 'Kathmandu',
  region: 'Bagmati',
  verified: true,
  rating: 4.5,
  reviews: 2,
  guide_count: 1,
  guide_ids: [2],
  guides: [{ id: 2, name: 'Sujal', image: '/sujal.jpg', role: 'Guide' }],
  available: true,
};

describe('WhoYoullMeet', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [AGENCY],
      })
    );
  });

  it('keeps the Guides tab by default and shows the page guide cards', async () => {
    render(
      <WhoYoullMeet experienceId={200016} availabilityStatus="verified" guideCount={1}>
        <div data-testid="guide-cards">guide card</div>
      </WhoYoullMeet>
    );

    expect(screen.getByText("Who you'll meet")).toBeInTheDocument();
    expect(screen.getByTestId('guide-cards')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Agencies (1)' })).toBeInTheDocument();
  });

  it('lists the agency with its guides and reports the selection', async () => {
    const onSelectAgency = vi.fn();
    render(
      <WhoYoullMeet
        experienceId={200016}
        date="2027-01-05"
        availabilityStatus="verified"
        guideCount={1}
        onSelectAgency={onSelectAgency}
      >
        <div data-testid="guide-cards">guide card</div>
      </WhoYoullMeet>
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Agencies (1)' }));
    await waitFor(() => expect(screen.getByText('Himalayan Trails Collective')).toBeInTheDocument());
    expect(screen.getByText(/1 guide · Sujal/)).toBeInTheDocument();
    expect(screen.queryByTestId('guide-cards')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /select agency himalayan/i }));
    expect(onSelectAgency).toHaveBeenCalledWith(AGENCY);
  });

  it('asks for a date before offering the agency', async () => {
    render(
      <WhoYoullMeet experienceId={200016} availabilityStatus="no-date" guideCount={0}>
        <div />
      </WhoYoullMeet>
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Agencies (1)' }));

    await waitFor(() => expect(screen.getByText('Himalayan Trails Collective')).toBeInTheDocument());
  });

  it('does not offer an agency that did not open the date', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [{ ...AGENCY, available: false }],
      })
    );
    const onSelectAgency = vi.fn();
    render(
      <WhoYoullMeet
        experienceId={200016}
        date="2027-01-05"
        availabilityStatus="verified"
        guideCount={0}
        onSelectAgency={onSelectAgency}
      >
        <div />
      </WhoYoullMeet>
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Agencies (1)' }));

    expect(await screen.findByText('Agency is not open on this date')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /select agency himalayan/i })
    ).toBeDisabled();
    expect(onSelectAgency).not.toHaveBeenCalled();
  });

  it('shows no Agencies tab when the experience has none', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => [] })
    );
    render(
      <WhoYoullMeet experienceId={1} availabilityStatus="verified" guideCount={2}>
        <div data-testid="guide-cards" />
      </WhoYoullMeet>
    );

    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: /Agencies/ })).toBeNull();
  });
});
