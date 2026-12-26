import { useState } from "react";
import { useLocale } from "../../app/locale";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import type { AICharacter, AIImage } from "../ai-messages/types";
import type { Cue, Library } from "./model";

function source(image: AIImage | undefined, library: Library) {
  return (
    image?.asset || (image?.command_id && library.portraits?.[image.command_id])
  );
}

export function Portrait({
  image,
  library,
}: {
  image?: AIImage;
  library: Library;
}) {
  const { t } = useLocale();
  const asset = source(image, library);
  const [failed, fail] = useState<string>();
  if (!asset || failed === asset)
    return (
      <span
        className="scene-portrait"
        role="img"
        aria-label={t("scenes.noPortrait")}
        title={t("scenes.noPortrait")}
      >
        ?
      </span>
    );
  return (
    <img
      className="scene-portrait"
      alt=""
      loading="lazy"
      src={"/overlay/assets/" + encodeURIComponent(asset)}
      onError={() => fail(asset)}
    />
  );
}

function differences(q: Cue, actor?: AICharacter, image?: AIImage) {
  const old = q.take_inputs;
  if (!old) return [];
  const reasons = [];
  if (old.character !== q.character) reasons.push("changedActor");
  if (old.text !== q.text) reasons.push("changedText");
  if (actor && image) {
    if (old.voice_id !== (image.voice_id || actor.voice_id))
      reasons.push("changedVoice");
    if (old.delivery !== (image.delivery || actor.default_delivery))
      reasons.push("changedDelivery");
  }
  return reasons;
}

export function TakeStatus({
  cue,
  actor,
  library,
  dirty,
  heard,
  accept,
  blocked,
}: {
  cue: Cue;
  actor?: AICharacter;
  library: Library;
  dirty: boolean;
  heard: boolean;
  accept: () => void;
  blocked: boolean;
}) {
  const { t } = useLocale();
  const tr = (key: string) => t("scenes." + key);
  const [confirm, setConfirm] = useState(false);
  const sound = library.sounds?.[cue.id];
  const image = actor?.images.find((im) => im.id === cue.image);
  const reasons = differences(cue, actor, image);
  const compatible =
    dirty && cue.take_inputs && image
      ? reasons.length === 0
      : (sound?.compatible ?? library.ready?.[cue.id]);
  const stale = !!cue.audio && !compatible && sound?.available !== false;
  const label = !cue.audio
    ? "missing"
    : sound?.available === false
      ? "noAudio"
      : stale
        ? "stale"
        : cue.take_inputs && cue.take_inputs.image !== cue.image
          ? "portraitChanged"
          : "ready";
  const detail = [tr(label), ...(stale ? reasons.map(tr) : [])].join(" · ");
  const canAccept = stale && sound?.expected && !dirty && !blocked;
  return (
    <>
      <span
        className="field-hint scene-take-status"
        role="status"
        data-state={label}
      >
        {detail}
        {(!image ||
          !source(image, library) ||
          (!dirty && sound?.portrait === false)) && (
          <strong className="field-error"> · {tr("noPortrait")}</strong>
        )}
        {dirty && <> · {tr("check")}</>}
      </span>
      {canAccept && (
        <>
          <Button
            type="button"
            disabled={!heard}
            onClick={() => setConfirm(true)}
          >
            {tr("acceptTake")}
          </Button>
          {!heard && <small className="field-hint">{tr("listenFirst")}</small>}
          {confirm && heard && (
            <Dialog
              id="accept-take"
              className="prompt-dialog"
              title={tr("acceptTake")}
              open
              onClose={() => setConfirm(false)}
              actions={
                <>
                  <Button type="button" onClick={() => setConfirm(false)}>
                    {t("pult.undo")}
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => {
                      setConfirm(false);
                      accept();
                    }}
                  >
                    {tr("acceptTake")}
                  </Button>
                </>
              }
            >
              <p>{detail}</p>
              <p>{tr("acceptWarning")}</p>
            </Dialog>
          )}
        </>
      )}
    </>
  );
}

export function PortraitPicker({
  cue,
  actor,
  library,
  choose,
}: {
  cue: Cue;
  actor?: AICharacter;
  library: Library;
  choose: (id: string) => void;
}) {
  const { t } = useLocale();
  const tr = (key: string) => t("scenes." + key);
  const [mode, show] = useState<"gallery" | "zoom">();
  const [query, search] = useState("");
  const image = actor?.images.find((im) => im.id === cue.image);
  const filtered =
    actor?.images.filter((im) =>
      (im.id + " " + im.description)
        .toLocaleLowerCase()
        .includes(query.trim().toLocaleLowerCase()),
    ) ?? [];
  const close = () => show(undefined);
  const label =
    image?.description || image?.id || tr("unknownEmotion") + " · " + cue.image;
  const delivery = (im: AIImage) =>
    t("ai.delivery." + (im.delivery || actor?.default_delivery));
  return (
    <div className="scene-portrait-picker">
      <Button
        type="button"
        aria-label={tr("zoom")}
        disabled={!source(image, library)}
        onClick={() => show("zoom")}
      >
        <Portrait image={image} library={library} />
      </Button>
      <div>
        <small>{tr("emotion")}</small>
        <Button
          type="button"
          className="scene-emotion"
          aria-haspopup="dialog"
          aria-label={tr("emotion") + " · " + label}
          title={label}
          onClick={() => {
            search("");
            show("gallery");
          }}
        >
          <span>{label}</span> ▾
        </Button>
        {image && (
          <small className="field-hint">
            {image.voice_id
              ? tr("overrideVoice") + " · " + image.voice_id
              : tr("defaultVoice")}{" "}
            · {delivery(image)}
          </small>
        )}
      </div>
      {mode && (
        <Dialog
          open
          id="scene-portraits"
          title={
            (mode === "zoom" ? tr("zoom") : tr("chooseEmotion")) +
            " · " +
            (actor?.label ?? cue.character ?? "")
          }
          onClose={close}
          actions={
            <Button type="button" onClick={close}>
              {t("ai.close")}
            </Button>
          }
        >
          {mode === "zoom" ? (
            <div className="scene-zoom">
              <Portrait image={image} library={library} />
              <p>{label}</p>
            </div>
          ) : (
            <>
              <input
                type="search"
                autoFocus
                aria-label={tr("searchEmotion")}
                placeholder={tr("searchEmotion")}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <div className="scene-gallery">
                {filtered.map((im) => {
                  const reasons = differences(cue, actor, im);
                  const marker =
                    !cue.audio || library.sounds?.[cue.id]?.available === false
                      ? undefined
                      : !cue.take_inputs
                        ? "unknownTake"
                        : reasons.includes("changedVoice")
                          ? "changedVoice"
                          : reasons.includes("changedDelivery")
                            ? "changedDelivery"
                            : reasons[0] || "fits";
                  return (
                    <button
                      type="button"
                      className="pult-leaf"
                      key={im.id}
                      aria-pressed={im.id === cue.image}
                      onClick={() => {
                        close();
                        if (im.id !== cue.image) choose(im.id);
                      }}
                    >
                      <Portrait image={im} library={library} />
                      <strong>{im.id}</strong>
                      <span title={im.description}>{im.description}</span>
                      <small>
                        {delivery(im)}
                        {im.voice_id && " · " + tr("overrideVoice")}
                      </small>
                      {marker && (
                        <small data-state={marker}>{tr(marker)}</small>
                      )}
                    </button>
                  );
                })}
              </div>
              {!filtered.length && <p role="status">{t("pult.noResults")}</p>}
            </>
          )}
        </Dialog>
      )}
    </div>
  );
}
