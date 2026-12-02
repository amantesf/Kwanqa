import type { Metadata } from 'next';
import { Suspense } from 'react';
import Phrasebook from '@/components/Phrasebook';
import { sharePreview } from '@/lib/seo';

const description =
  'Every key Amharic and English phrase and dialogue from a camp on one page, with audio and transliteration, to review before or after your lessons.';

export const metadata: Metadata = {
  title: 'Phrasebook',
  description,
  openGraph: sharePreview('Amharic and English phrasebook · kwanqa', description),
};

export default function PhrasebookPage() {
  return (
    <main className="section" style={{ paddingTop: 40 }}>
      <div className="container">
        <Suspense fallback={null}>
          <Phrasebook />
        </Suspense>
      </div>
    </main>
  );
}
