# CyberGlobe

Interactive web application for exploring global cybersecurity incidents
through a 3D globe and interactive data visualizations.

## Prerequisites

- Node.js 24
- npm
- Git

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/McTehno/Cybersecurity-incident-causations.git
```

### 2. Navigate to the application directory

```bash
cd Cybersecurity-incident-causations/cyber-globe
```

### 3. Install dependencies

```bash
npm ci
```

### 4. Start the development server

```bash
npm run dev
```

Open http://localhost:5173 in your browser or use the URL displayed
in the terminal.

## Available Commands

| Command | Description |
|---------|-------------|
| `npm run dev` | Start the development server |
| `npm run build` | Build the application for production |
| `npm run preview` | Preview the production build |
| `npm run lint` | Check code quality |

## Izvor in tarče

Open [CyberGlobe](https://mctehno.github.io/Cybersecurity-incident-causations/#izvor-in-tarce)
after deployment, or append `#izvor-in-tarce` to the local URL.
To refresh the bundled records, run `python scripts/generate_connections.py`
from this directory with the project's deduplicated UMD CSV available.
