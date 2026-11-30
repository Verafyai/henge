import type { Metadata } from 'next';
import { RepoScreen } from './screen';
import '../chain/chain.css';

export const metadata: Metadata = { title: 'Repo history' };

/** History sits with the pinned repo, and only after Version Control is added. */
export default function RepoPage() {
  return <RepoScreen />;
}
