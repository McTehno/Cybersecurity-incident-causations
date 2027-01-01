import { ArrowUpDown } from 'lucide-react'
import type { ConnectionDataset, ConnectionSelection } from '../../../data/connections'
import CountryPicker from '../CountryPicker/CountryPicker'
import styles from './ConnectionBar.module.css'

interface Props {
  data: ConnectionDataset
  selection: ConnectionSelection
  assign: (side: 'attacker' | 'target', iso3: string | null) => void
  swap: () => void
  toggleBothWays: () => void
  preset: (selection: ConnectionSelection) => void
}

export default function ConnectionBar({
  data,
  selection,
  assign,
  swap,
  toggleBothWays,
  preset,
}: Props) {
  const { attacker, target, bothWays } = selection
  return (
    <section className={styles.bar} aria-label="Izbira držav">
      <CountryPicker
        data={data}
        side="attacker"
        value={attacker}
        other={target}
        onChange={(iso) => assign('attacker', iso)}
      />
      <button
        type="button"
        className={styles.swap}
        onClick={swap}
        disabled={!attacker && !target}
        aria-label="Zamenjaj izvor in tarčo"
        title="Zamenjaj izvor in tarčo"
      >
        <ArrowUpDown size={16} />
      </button>
      <CountryPicker
        data={data}
        side="target"
        value={target}
        other={attacker}
        onChange={(iso) => assign('target', iso)}
      />
      <div className={styles.shortcuts}>
        <button
          type="button"
          onClick={() => preset({ attacker: 'RUS', target: 'UKR', bothWays: false })}
        >
          Rusija → Ukrajina
        </button>
        <button
          type="button"
          onClick={() => preset({ attacker: 'RUS', target: null, bothWays: false })}
        >
          Rusija → svet
        </button>
      </div>
      {attacker && target && (
        <label className={styles.both}>
          <input type="checkbox" checked={bothWays} onChange={toggleBothWays} />
          Obe smeri
        </label>
      )}
    </section>
  )
}
