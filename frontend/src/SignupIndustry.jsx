import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BriefcaseIcon, BuildingLibraryIcon, EllipsisHorizontalCircleIcon,
  FireIcon, TruckIcon, WrenchScrewdriverIcon,
} from '@heroicons/react/24/outline'
import { AuthPage } from './AppPagesExtra'

const LABELS = {
  en: {
    title: "What's your industry?", subtitle: 'Choose the industry that best describes your fleet.',
    trucking: 'Trucking', construction: 'Construction', public: 'Public sector',
    oil: 'Oil and gas', field: 'Field services', other: 'All others',
    soon: 'Coming soon', next: 'Continue', legend: 'Choose your industry',
  },
  fr: {
    title: 'Quel est votre secteur ?', subtitle: 'Choisissez le secteur qui decrit le mieux votre flotte.',
    trucking: 'Transport routier', construction: 'Construction', public: 'Secteur public',
    oil: 'Petrole et gaz', field: 'Services sur le terrain', other: 'Autres secteurs',
    soon: 'Bientot disponible', next: 'Continuer', legend: 'Choisissez votre secteur',
  },
  es: {
    title: 'Cual es su sector?', subtitle: 'Elija el sector que mejor describa su flota.',
    trucking: 'Transporte por carretera', construction: 'Construccion', public: 'Sector publico',
    oil: 'Petroleo y gas', field: 'Servicios de campo', other: 'Otros sectores',
    soon: 'Proximamente', next: 'Continuar', legend: 'Elija su sector',
  },
}

const INDUSTRIES = [
  { key: 'trucking', Icon: TruckIcon, available: true },
  { key: 'construction', Icon: WrenchScrewdriverIcon },
  { key: 'public', Icon: BuildingLibraryIcon },
  { key: 'oil', Icon: FireIcon },
  { key: 'field', Icon: BriefcaseIcon },
  { key: 'other', Icon: EllipsisHorizontalCircleIcon },
]

export default function SignupIndustry({ language }) {
  const [selected, setSelected] = useState('')
  const navigate = useNavigate()
  const labels = LABELS[language] ?? LABELS.en

  function continueToSignup(event) {
    event.preventDefault()
    if (selected === 'trucking') navigate('/signup/create')
  }

  return (
    <AuthPage title={labels.title} subtitle={labels.subtitle} language={language} variant="signup">
      <form className="industry-form" onSubmit={continueToSignup}>
        <fieldset className="industry-grid">
          <legend className="sr-only">{labels.legend}</legend>
          {INDUSTRIES.map(({ key, Icon, available }) => (
            <label key={key} className={`industry-option${selected === key ? ' is-selected' : ''}${available ? '' : ' is-unavailable'}`}>
              <input
                type="radio"
                name="industry"
                value={key}
                checked={selected === key}
                disabled={!available}
                onChange={() => setSelected(key)}
              />
              <Icon className="industry-icon" aria-hidden="true" />
              <span className="industry-name">{labels[key]}</span>
              {!available && <span className="industry-soon">{labels.soon}</span>}
            </label>
          ))}
        </fieldset>
        <button className="auth-primary industry-continue" type="submit" disabled={!selected}>{labels.next}</button>
      </form>
    </AuthPage>
  )
}
