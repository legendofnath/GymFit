import Link from "next/link";

export const metadata = { title: "Health notice and privacy · Plate Expectations" };

/** Health notice, privacy and the basics of using Plate Expectations. Plain language; a draft until reviewed. */
export default function LegalPage() {
  return (
    <article className="mx-auto flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="display">Health notice and privacy</h1>
        <p className="muted small">Last updated December 5, 2026</p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="display text-3xl">Health notice</h2>
        <p>
          Plate Expectations suggests workouts from general training guidelines. It is not medical advice, and it is not a doctor,
          physical therapist or coach who knows your body.
        </p>
        <p>Talk to a doctor before starting or changing an exercise routine if any of these apply to you:</p>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>a heart condition, high blood pressure, chest pain, or fainting or dizziness during exercise</li>
          <li>a recent injury, surgery, or ongoing joint, back or bone problem</li>
          <li>pregnancy or having recently given birth</li>
          <li>diabetes, asthma or another condition that exercise affects</li>
          <li>medication that affects your heart rate, blood pressure or balance</li>
        </ul>
        <p>
          Stop and get help if you feel chest pain, severe shortness of breath, dizziness, or sharp pain in a joint.
          Pain is not something to push through.
        </p>
        <p>
          Use the equipment as the gym and the manufacturer intend. Use safety pins, collars or a spotter for heavy
          barbell work. Suggested weights are estimates: start lighter if you are unsure, and change any weight or
          exercise that doesn&apos;t feel right. You train at your own risk.
        </p>
        <p>Plate Expectations is for people 18 and older.</p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="display text-3xl">Privacy</h2>
        <p>
          You don&apos;t need an account. Everything you enter (your profile, gym, equipment changes, workouts and body
          weight) is saved only in this browser on this device. Plate Expectations has no server that receives it.
        </p>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            The app is hosted by Vercel. Like any website host, it receives basic request information when pages load,
            such as your IP address and browser type. It does not receive your workouts or profile.
          </li>
          <li>If you send feedback, it includes what you write, your device and browser, and recent app errors. Nothing else.</li>
          <li>
            Backups you download are files on your device. Keep them somewhere private; they contain your body weight
            and workouts.
          </li>
          <li>
            Clearing this site&apos;s data in your browser, or deleting the app from your home screen, deletes everything.
            Download a backup first from your{" "}
            <Link href="/setup" className="underline underline-offset-4">
              profile
            </Link>
            .
          </li>
        </ul>
        <p>When accounts are added, this page will change first and you&apos;ll be asked before any data leaves your device.</p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="display text-3xl">Gyms and equipment</h2>
        <p>
          Plate Expectations is not affiliated with, endorsed by or sponsored by LA Fitness or any other gym. Gym names are used only
          to identify locations. Equipment lists are best guesses and member edits, and may not match what a gym has on
          a given day.
        </p>
      </section>
    </article>
  );
}
