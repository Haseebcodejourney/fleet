import { useState } from 'react'
import { Link } from 'react-router-dom'

const LABELS = {
  en: {
    step: 'Step', of: 'of', titles: ['How many vehicle assets do you operate?', 'What is your company email?', 'Tell us more about yourself', 'Set up your account'],
    fleet: 'Choose your fleet size', vehicles: 'vehicles', fleetNote: 'Your selection is used only during onboarding and is not saved.',
    first: 'First name', last: 'Last name', next: 'Continue', back: 'Back',
    companyRequired: 'Enter a company name for a fleet company workspace.',
    passwordHint: 'At least 8 characters, including letters and numbers.',
    creating: 'Creating workspace...',
  },
  fr: {
    step: 'Etape', of: 'sur', titles: ['Combien de vehicules exploitez-vous ?', 'Quel est votre e-mail professionnel ?', 'Parlez-nous de vous', 'Configurez votre compte'],
    fleet: 'Choisissez la taille de votre flotte', vehicles: 'vehicules', fleetNote: "Votre choix est utilise uniquement pendant cette inscription et n'est pas enregistre.",
    first: 'Prenom', last: 'Nom', next: 'Continuer', back: 'Retour',
    companyRequired: "Saisissez un nom d'entreprise pour un espace entreprise.",
    passwordHint: 'Au moins 8 caracteres, avec des lettres et des chiffres.',
    creating: "Creation de l'espace...",
  },
  es: {
    step: 'Paso', of: 'de', titles: ['Cuantos vehiculos opera?', 'Cual es su correo empresarial?', 'Cuentenos sobre usted', 'Configure su cuenta'],
    fleet: 'Elija el tamano de su flota', vehicles: 'vehiculos', fleetNote: 'Su seleccion se usa solo durante el registro y no se guarda.',
    first: 'Nombre', last: 'Apellido', next: 'Continuar', back: 'Atras',
    companyRequired: 'Ingrese el nombre de la empresa para un espacio empresarial.',
    passwordHint: 'Al menos 8 caracteres, con letras y numeros.',
    creating: 'Creando espacio...',
  },
}

const FIELD = 'flex flex-col gap-1.5 [&_label]:font-head [&_label]:text-[11px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-muted [&_input]:min-h-[50px] [&_input]:rounded [&_input]:border [&_input]:border-border-strong [&_input]:bg-white/[0.045] [&_input]:px-3.5 [&_input]:py-3 [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent focus:[&_input]:bg-accent-soft [&_select]:min-h-[50px] [&_select]:rounded [&_select]:border [&_select]:border-border-strong [&_select]:bg-white/[0.045] [&_select]:px-3.5 [&_select]:text-ink'
const FLEET_GROUPS = ['0', '1-5', '6-20', '21-50', '51-100', '101+']

export default function SignupOnboarding({ language, copy, registerForm, setRegisterForm, handleRegister, authLoading, setAuthMessage }) {
  const [step, setStep] = useState(0)
  const [fleetSize, setFleetSize] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [stepError, setStepError] = useState('')
  const labels = LABELS[language] ?? LABELS.en

  function changeStep(nextStep) {
    setStepError('')
    setAuthMessage('')
    setStep(nextStep)
  }

  function submit(event) {
    event.preventDefault()
    if (step < 3) {
      changeStep(step + 1)
      return
    }
    if (registerForm.account_type === 'company' && !registerForm.company_name.trim()) {
      setAuthMessage('')
      setStepError(labels.companyRequired)
      setStep(2)
      return
    }
    handleRegister(event, { full_name: `${firstName.trim()} ${lastName.trim()}` })
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      <div>
        <p className="font-head text-xs font-bold uppercase tracking-wider text-accent" aria-live="polite">{labels.step} {step + 1} {labels.of} 4</p>
        <div className="mt-2 flex gap-1.5" aria-hidden="true">
          {[0, 1, 2, 3].map((index) => <span key={index} className={`h-1 flex-1 rounded-full ${index <= step ? 'bg-accent' : 'bg-border-strong'}`} />)}
        </div>
        <h3 className="mt-4 font-head text-xl font-semibold text-ink">{labels.titles[step]}</h3>
      </div>

      {step === 0 && (
        <fieldset aria-describedby="fleet-size-note">
          <legend className="mb-3 font-head text-[11px] font-bold uppercase tracking-wider text-muted">{labels.fleet}</legend>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {FLEET_GROUPS.map((group) => (
              <label key={group} className={`relative flex min-h-[78px] cursor-pointer flex-col justify-center rounded-xl border px-4 py-3 transition focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent ${fleetSize === group ? 'border-accent bg-accent-soft' : 'border-border-strong bg-white/[0.045] hover:border-accent/70 hover:bg-white/[0.08]'}`}>
                <input className="sr-only" type="radio" name="fleet-size" value={group} required checked={fleetSize === group} onChange={(e) => setFleetSize(e.target.value)} />
                <span className="font-head text-lg font-bold text-ink">{group}</span>
                <span className="text-xs text-muted">{labels.vehicles}</span>
                <span aria-hidden="true" className={`absolute right-3 top-3 h-3.5 w-3.5 rounded-full border ${fleetSize === group ? 'border-accent bg-accent' : 'border-white/30'}`} />
              </label>
            ))}
          </div>
          <p id="fleet-size-note" className="mt-3 text-xs leading-relaxed text-muted">{labels.fleetNote}</p>
        </fieldset>
      )}
      {step === 1 && (
        <div className={FIELD}>
          <label htmlFor="signup-email">{copy.workEmail}</label>
          <input id="signup-email" required type="email" autoComplete="email" placeholder={copy.emailPlaceholder} value={registerForm.email} onChange={(e) => setRegisterForm((f) => ({ ...f, email: e.target.value }))} />
        </div>
      )}
      {step === 2 && (
        <>
          <div className={FIELD}>
            <label htmlFor="signup-first-name">{labels.first}</label>
            <input id="signup-first-name" required pattern=".*\S.*" autoComplete="given-name" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          </div>
          <div className={FIELD}>
            <label htmlFor="signup-last-name">{labels.last}</label>
            <input id="signup-last-name" required pattern=".*\S.*" autoComplete="family-name" value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </div>
          <div className={FIELD}>
            <label htmlFor="company-name">{copy.companyName} {registerForm.account_type === 'company' ? '' : copy.optional}</label>
            <input id="company-name" required={registerForm.account_type === 'company'} pattern=".*\S.*" autoComplete="organization" placeholder={copy.companyPlaceholder} value={registerForm.company_name} onChange={(e) => setRegisterForm((f) => ({ ...f, company_name: e.target.value }))} />
          </div>
          {stepError && <p role="alert" className="text-sm text-[#ffe5d8]">{stepError}</p>}
        </>
      )}
      {step === 3 && (
        <>
          <div className={FIELD}>
            <label htmlFor="signup-password">{copy.createPassword}</label>
            <input id="signup-password" required type="password" autoComplete="new-password" minLength={8} pattern="(?=.*[A-Za-z])(?=.*[0-9]).{8,}" aria-describedby="signup-password-hint" placeholder={copy.newPasswordPlaceholder} value={registerForm.password} onChange={(e) => setRegisterForm((f) => ({ ...f, password: e.target.value }))} />
            <p id="signup-password-hint" className="text-xs text-muted">{labels.passwordHint}</p>
          </div>
          <div className={FIELD}>
            <label htmlFor="account-type">{copy.workspaceType}</label>
            <select id="account-type" value={registerForm.account_type} onChange={(e) => setRegisterForm((f) => ({ ...f, account_type: e.target.value }))}>
              <option value="individual">{copy.independentOperator}</option>
              <option value="company">{copy.fleetCompany}</option>
            </select>
          </div>
        </>
      )}

      <button type="submit" className="inline-flex w-full items-center justify-center rounded-md bg-accent px-6 py-3 font-head text-sm font-bold uppercase tracking-wide text-ink transition hover:bg-accent-hot disabled:cursor-default disabled:opacity-45" disabled={authLoading}>{authLoading ? labels.creating : step === 3 ? copy.createWorkspace : labels.next}</button>
      {step > 0 && <button type="button" className="self-center text-sm font-semibold text-muted transition hover:text-accent disabled:opacity-50" disabled={authLoading} onClick={() => changeStep(step - 1)}>{labels.back}</button>}
      <p className="mt-1.5 flex flex-wrap items-center justify-center gap-2 text-center text-xs text-muted [&_a]:font-semibold [&_a]:text-ink hover:[&_a]:text-accent [&_span]:text-accent">{copy.alreadyHaveAccess} <Link to="/login">{copy.signIn}</Link><span>•</span><Link to="/">{copy.home}</Link></p>
    </form>
  )
}
