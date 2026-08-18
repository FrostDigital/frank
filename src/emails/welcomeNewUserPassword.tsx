import { Body, Button, Container, Head, Heading, Html, Preview, Section, Text } from "@react-email/components"
import { button, container, footer, main, paragraph, spacing } from "./styles"
import { languages } from "@/languages/languages";

/**
 * Welcome email for users that sign in with username + password.
 * The password itself is never included; the administrator hands it over out-of-band.
 */
export const WelcomeNewUserPasswordEmail = ({ url, language }: { url: string, language: string }) => {

    //@ts-ignore
    let lang = languages[language]
    if(!lang) lang= languages.en;

    function getPhrase(phraseId : string){
        const frank = process.env.BRANDING_FRANK ||  "Frank"
        let value = lang?.phrases[phraseId]  || ""
        return value.replace("{frank}", frank)
    }

    return (
    <Html>
        <Head />
        <Preview>{getPhrase("email_welcomenewuser_password_preview")}</Preview>
        <Body style={main}>
            <Container style={container}>
                <Section style={{ textAlign: "center" }}>
                    <Heading>{getPhrase("email_welcomenewuser_password_heading")}</Heading>
                    <Text style={spacing}></Text>
                    <Text style={paragraph}>{getPhrase("email_welcomenewuser_password_text1")}</Text>
                    <Text style={paragraph}>{getPhrase("email_welcomenewuser_password_text2")}</Text>
                    <Text style={spacing}></Text>

                    <Button pX={0} pY={20} style={button} href={url}>
                        {getPhrase("email_welcomenewuser_password_login")}
                    </Button>

                    <Text style={spacing}></Text>

                    <Text style={footer}>{ (process.env.BRANDING_FRANK || "FRANK").toUpperCase() }</Text>
                </Section>
            </Container>
        </Body>
    </Html>
)}

export default WelcomeNewUserPasswordEmail
