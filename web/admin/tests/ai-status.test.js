import test from "node:test";
import assert from "node:assert/strict";
import { createAIChat } from "../../shared/ai-status.js";

function fixture() {
  const visible=new Map(), renders=[];
  const chat=createAIChat({t:key=>key,exists:key=>visible.has(key),render:frame=>{renders.push(frame);visible.set(frame.platform+'\0'+frame.id,frame);},update:(key,frame)=>visible.set(key,frame)});
  return {chat,visible,renders};
}
const source={platform:"twitch",id:"1",message:"!jake forbidden raw text",display_name:"Viewer",is_command:true};
const status=(state,revision,display_text="")=>({message_platform:"twitch",message_id:"1",name:"Viewer",kind:"character_reply",state,revision,display_text});

test("declined admissions show a safe reason and hide unchecked text", () => {
  for (const state of ["viewer_cooldown", "global_interval", "queue_full", "provider_backoff", "authentication"]) {
    const { chat, renders } = fixture();
    chat.message({ ...source, ai_status: status(state, 1) });
    assert.equal(renders[0].message, "");
    assert.equal(renders[0].ai_severity, "warning");
    assert.equal(renders[0].ai_label, state === "authentication" ? "ai.public.unavailable" : "ai.state." + state);
  }
});

test("AI source is redacted and status-before-message preserves approved authorship",()=>{
 const {chat,visible,renders}=fixture();
 chat.status(status("dispatched",5,"Approved question"));
 chat.message(source);
 assert.equal(renders.length,1);
 assert.equal(visible.get('twitch\0'+'1').message,"Approved question");
 assert.equal(visible.get('twitch\0'+'1').is_command,false);
 chat.status(status("queued",1));
 assert.equal(visible.get('twitch\0'+'1').message,"Approved question");
});
test("AI pending is safe, terminal reinserts once, repeated updates never resurrect it",()=>{
 const {chat,visible,renders}=fixture();
 chat.message(source);
 assert.equal(renders[0].message,"");
 assert.equal(renders[0].ai_label,"ai.public.preparingReply");
 visible.clear();
 chat.status(status("synthesizing",3,"Allowed"));
 assert.equal(renders.length,1);
 chat.status(status("failed",4,"Allowed"));
 assert.equal(renders.length,2);
 assert.equal(renders[1].message,"Allowed");
 assert.equal(renders[1].ai_severity,"error");
 visible.clear();chat.status(status("failed",4,"Allowed"));chat.message(source);
 assert.equal(renders.length,2);
});
test("AI rejected text stays hidden; deleted source never returns from late statuses",()=>{
 const {chat,visible,renders}=fixture();chat.message(source);
 chat.status(status("rejected",2,"Unsafe"));
 assert.equal(visible.get('twitch\0'+'1').message,"");
 assert.equal(visible.get('twitch\0'+'1').ai_severity,"warning");
 chat.remove("twitch","1");visible.clear();chat.status(status("dispatched",8,"Allowed"));
 assert.equal(renders.length,1);
});

test("scene outcomes are localized terminal warnings",async()=>{
 const {aiTerminal,aiSeverity,publicAILabel}=await import("../../shared/ai-status.js");
 for(const lang of ["ru","en"]){
  const strings=(await import("../../shared/locales/"+lang+".js")).default;
  for(const state of ["scene_busy","scene_closing","scene_closed","scene_changed","scene_viewers_disabled","character_unavailable"]){
    assert.equal(aiTerminal(state),true);
    if(state==="scene_closed"||state==="scene_changed")assert.equal(publicAILabel({state:"canceled",cancellation_reason:state},k=>strings[k]),strings["ai.state."+state]);
    assert.equal(aiSeverity(state),"warning");
    assert.ok(strings["ai.state."+state]);
    assert.equal(publicAILabel({state},k=>strings[k]),strings["ai.state."+state]);
  }
 }
});
