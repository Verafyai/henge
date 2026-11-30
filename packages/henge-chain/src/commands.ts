/** Test Swarm commands, shared by the CLI and the web view. */
import type { PrivacyLevel } from './private';
import type { TestSwarm } from './testswarm';

export const TESTSWARM_HELP = `commands:
  add [agent]            add a member (or a bonded agent)
  remove <id>            member leaves; bond enters cooldown
  offline <id> | online <id>
  bond <id> <TEST>       bond more test stake
  unbond <id> <TEST>     start unbonding
  withdraw <id>          move matured unbonding and free TEST balance to withdrawable
  job [prompt]           submit a test inference job
  cheat <id>             that member fakes its next receipt; watch the fraud proof and slash
  doublesign             the sequencer signs two headers; a member reports it
  private off|encrypted|shielded
  phase 1|2              single sequencer, or committee rotation with BLS finality
  ecash on|off
  vote <hip> yes|no|abstain
  auto on|off            automatic jobs each block
  status | members | log`;

export function runCommand(swarm: TestSwarm, line: string): string {
  const [cmd, a, b] = line.trim().split(/\s+/);
  const needsId = ['remove', 'offline', 'online', 'bond', 'unbond', 'withdraw', 'cheat'];
  if (cmd && needsId.includes(cmd) && !swarm.members.has(a ?? '')) return `no member "${a ?? ''}". Members: ${[...swarm.members.keys()].join(', ')}`;
  switch (cmd) {
    case 'help':
      return TESTSWARM_HELP;
    case 'add':
      return `added ${swarm.addMember(a === 'agent')}`;
    case 'remove':
      swarm.removeMember(a!);
      return `removing ${a}`;
    case 'offline':
    case 'online':
      swarm.setOnline(a!, cmd === 'online');
      return `${a} ${cmd}`;
    case 'bond':
      swarm.bond(a!, Number(b));
      return 'bond queued';
    case 'unbond':
      swarm.unbond(a!, Number(b));
      return 'unbond queued';
    case 'withdraw':
      swarm.withdraw(a!);
      return 'withdraw queued';
    case 'job':
      void swarm.submitJob(line.trim().slice(4).trim() || undefined);
      return 'job queued';
    case 'cheat':
      swarm.cheat(a!);
      return `cheat armed for ${a}`;
    case 'doublesign':
      swarm.cheatDoubleSign();
      return 'double-sign armed';
    case 'private':
      if (!['off', 'encrypted', 'shielded'].includes(a ?? '')) return 'private off|encrypted|shielded';
      swarm.setPrivacy(a as PrivacyLevel);
      return `private mode ${a}`;
    case 'phase':
      swarm.setPhase(a === '1' ? 1 : 2);
      return `phase ${a}`;
    case 'ecash':
      swarm.ecashOn = a !== 'off';
      return `ecash ${swarm.ecashOn ? 'on' : 'off'}`;
    case 'vote':
      swarm.vote(Number(a), (b as 'yes' | 'no' | 'abstain') ?? 'yes');
      return 'votes queued';
    case 'auto':
      swarm.auto = a !== 'off';
      return `auto ${swarm.auto ? 'on' : 'off'}`;
    case 'status':
      return JSON.stringify(swarm.snapshot().metrics, null, 2);
    case 'members':
      return swarm
        .snapshot()
        .members.map((m) => `${m.id.padEnd(10)} ${m.agent ? 'AGENT' : 'HUMAN'} ${m.online ? 'online ' : 'offline'} bond ${m.bondedTest} rep ${m.reputation} slashed ${m.slashedTest}${m.onCommittee ? ' committee' : ''}`)
        .join('\n');
    case 'log':
      return swarm.log.slice(-20).map((l) => `#${l.height} ${l.kind}: ${l.text}`).join('\n');
    default:
      return `unknown command "${cmd ?? ''}". ${TESTSWARM_HELP}`;
  }
}
