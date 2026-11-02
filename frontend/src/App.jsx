import { LanguageContext, AccountProfileContext } from './appContexts'
import AppRoutes from './AppRoutes'
import { useAppController } from './useAppController'

function App() {
  const controller = useAppController()

  return (
    <LanguageContext value={{ language: controller.language, setLanguage: controller.setLanguage }}>
      <AccountProfileContext value={{
        profile: controller.accountProfile,
        status: controller.accountProfileStatus,
        error: controller.accountProfileError,
      }}>
        <AppRoutes {...controller} />
      </AccountProfileContext>
    </LanguageContext>
  )
}

export default App
