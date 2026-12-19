using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web;
using System.Web.Script.Serialization;
using Map=System.Collections.Generic.Dictionary<string,object>;

public class Profile {
 public string Client, Subject, Email, Access, Refresh, Identity, Scope, Model;
 public long Expires;
 public bool Welcomed;
 public override string ToString(){return Email+"  ("+Client.Substring(Math.Max(0,Client.Length-6))+")";}
}
public class Settings {
 public string Host="urn:uuid:"+Guid.NewGuid(), Pair="", Active="";
 public List<Profile> Profiles=new List<Profile>();
}
public static class Identity {
 public const string Api="https://api.openai.com/v1", Issuer="https://auth.openai.com";
 static readonly string Dir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"CameraCompanion");
 static string FileName=Path.Combine(Dir,"settings.bin");
 public static Settings Config;
 public static readonly HttpClient Http=new HttpClient(new HttpClientHandler{AllowAutoRedirect=false}){Timeout=TimeSpan.FromSeconds(30)};
 public static string Json(object o){return new JavaScriptSerializer{MaxJsonLength=16000000}.Serialize(o);}
 public static Map Parse(string s){return new JavaScriptSerializer{MaxJsonLength=16000000}.Deserialize<Map>(s);}
 public static string Str(this Map m,string key){object o;return m!=null&&m.TryGetValue(key,out o)?Convert.ToString(o):"";}
 public static IEnumerable<Map> Rows(this Map m,string key){
  if(!m.ContainsKey(key))yield break;
  var arr=m[key] as System.Collections.IEnumerable;
  if(arr!=null)foreach(var obj in arr)if(obj is Map)yield return (Map)obj;
 }
 public static long Now(){return (long)(DateTime.UtcNow-new DateTime(1970,1,1)).TotalSeconds;}
 public static void Load(){
  Directory.CreateDirectory(Dir);
  Config=File.Exists(FileName)?new JavaScriptSerializer().Deserialize<Settings>(Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(FileName),null,DataProtectionScope.CurrentUser))):new Settings();
  Save();
 }
 public static void Save(){
  string tmp=FileName+"."+Guid.NewGuid()+".tmp";
  File.WriteAllBytes(tmp,ProtectedData.Protect(Encoding.UTF8.GetBytes(Json(Config)),null,DataProtectionScope.CurrentUser));
  if(File.Exists(FileName))File.Replace(tmp,FileName,null);else File.Move(tmp,FileName);
 }
 static string B64(byte[] a){return Convert.ToBase64String(a).TrimEnd('=').Replace('+','-').Replace('/','_');}
 static byte[] Decode(string s){return Convert.FromBase64String(s.Replace('-','+').Replace('_','/').PadRight((s.Length+3)/4*4,'='));}
 static string RandomKey(){var bytes=new byte[32];using(var rng=RandomNumberGenerator.Create())rng.GetBytes(bytes);return B64(bytes);}
 static void Check(bool ok){if(!ok)throw new InvalidOperationException("ChatGPT could not verify this sign-in. Please reconnect.");}
 static async Task<Map> Validate(string token,string client,string nonce){
  var a=token.Split('.');Check(a.Length==3);
  Map header=Parse(Encoding.UTF8.GetString(Decode(a[0])));
  Check(header.Str("alg")=="RS256");
  var keys=Parse(await Http.GetStringAsync(Issuer+"/.well-known/jwks.json"));
  var key=keys.Rows("keys").FirstOrDefault(k=>k.Str("kid")==header.Str("kid")&&k.Str("kty")=="RSA");
  Check(key!=null);
  using(var rsa=new RSACryptoServiceProvider(new CspParameters(24))){
   rsa.PersistKeyInCsp=false;
   rsa.ImportParameters(new RSAParameters{Modulus=Decode(key.Str("n")),Exponent=Decode(key.Str("e"))});
   Check(rsa.VerifyData(Encoding.ASCII.GetBytes(a[0]+"."+a[1]),"SHA256",Decode(a[2])));
  }
  var m=Parse(Encoding.UTF8.GetString(Decode(a[1])));
  var audiences=m["aud"] as System.Collections.IEnumerable;
  Check(m.Str("aud")==client||(!(m["aud"] is string)&&audiences!=null&&audiences.Cast<object>().Any(x=>Convert.ToString(x)==client)));
  Check(m.Str("iss")==Issuer&&long.Parse(m.Str("exp"))>Now()&&m.Str("nonce")==nonce&&m.Str("sub")!="");
  if(m.ContainsKey("azp"))Check(m.Str("azp")==client);
  return m;
 }
 static async Task<Map> Tokens(Dictionary<string,string> fields){
  fields["resource"]=Api;
  using(var res=await Http.PostAsync(Issuer+"/api/accounts/oauth/token",new FormUrlEncodedContent(fields))){
   if(!res.IsSuccessStatusCode)throw new InvalidOperationException("Please use Continue with ChatGPT to renew access.");
   return Parse(await res.Content.ReadAsStringAsync());
  }
 }
 static void Update(Profile p,Map t){
  var scope=t.ContainsKey("scope")?t.Str("scope"):p.Scope;
  if(scope==null||!scope.Split(' ').Contains("chatgpt.tokens.use.direct"))throw new InvalidOperationException("Allow ChatGPT plan usage when you sign in.");
  Check(t.Str("access_token")!="");
  long exp=Now()+long.Parse(t.Str("expires_in"));
  p.Scope=scope;p.Access=t.Str("access_token");p.Expires=exp;
  if(t.Str("refresh_token")!="")p.Refresh=t.Str("refresh_token");
  if(t.Str("id_token")!="")p.Identity=t.Str("id_token");
 }
 public static async Task Renew(Profile p){
  if(!String.IsNullOrEmpty(p.Access)&&p.Expires>Now()+90)return;
  if(String.IsNullOrEmpty(p.Refresh))throw new InvalidOperationException("Sign in to ChatGPT again.");
  var t=await Tokens(new Dictionary<string,string>{{"grant_type","refresh_token"},{"client_id",p.Client},{"refresh_token",p.Refresh}});
  Update(p,t);Save();
 }
 public static async Task<bool> Revoke(Profile p){
  bool done=String.IsNullOrEmpty(p.Refresh);
  for(int i=0;i<2&&!done;i++)try{
   if(i>0)await Task.Delay(1000);
   var url=new Uri(Parse(await Http.GetStringAsync(Issuer+"/.well-known/openid-configuration")).Str("revocation_endpoint"));
   Check(url.GetLeftPart(UriPartial.Authority)==Issuer);
   using(var r=await Http.PostAsync(url,new FormUrlEncodedContent(new Dictionary<string,string>{{"client_id",p.Client},{"token",p.Refresh},{"token_type_hint","refresh_token"}})))done=r.StatusCode==HttpStatusCode.OK;
  }catch{}
  p.Access=p.Refresh=p.Identity=p.Scope=null;p.Expires=0;Save();return done;
 }
 public static async Task<Profile> Login(Profile saved){
  string state=RandomKey(),nonce=RandomKey(),verifier=RandomKey(),challenge;
  using(var hash=SHA256.Create())challenge=B64(hash.ComputeHash(Encoding.ASCII.GetBytes(verifier)));
  var listener=new TcpListener(IPAddress.Loopback,0);
  listener.ExclusiveAddressUse=true;listener.Start();
  string redirect="http://127.0.0.1:"+((IPEndPoint)listener.LocalEndpoint).Port+"/auth/callback";
  var fields=new Dictionary<string,string>{{"client_id",saved==null?"dynamic_agent_client":saved.Client},{"ext_agent_host_id",Config.Host},{"redirect_uri",redirect},{"scope","openid profile email offline_access resource.invoke chatgpt.tokens.use.direct"},{"resource",Api},{"state",state},{"nonce",nonce},{"response_type","code"},{"code_challenge",challenge},{"code_challenge_method","S256"}};
  if(saved==null)fields["agent_name_hint"]="Drew Camera Companion";
  else if(!String.IsNullOrEmpty(saved.Email))fields["login_hint"]=saved.Email;
  string code=null,issued=null;
  try{
   string query=await new FormUrlEncodedContent(fields).ReadAsStringAsync();
   Process.Start(new ProcessStartInfo(Issuer+"/api/accounts/authorize?"+query){UseShellExecute=true});
   var limit=Task.Delay(240000);
   while(code==null){
    var accept=listener.AcceptTcpClientAsync();
    if(await Task.WhenAny(accept,limit)!=accept)throw new InvalidOperationException("Sign-in timed out. Please reconnect.");
    using(var tcp=await accept)using(var stream=tcp.GetStream()){
     var reader=new StreamReader(stream,Encoding.ASCII);
     var line=reader.ReadLineAsync();
     if(await Task.WhenAny(line,Task.Delay(4000))!=line)continue;
     string first=await line;
     if(first==null||!first.StartsWith("GET /auth/callback?")||first.Length>20000)continue;
     var uri=new Uri("http://127.0.0.1"+first.Split(' ')[1]);
     var args=HttpUtility.ParseQueryString(uri.Query);
     if(args["state"]!=state)continue;
     var msg=Encoding.ASCII.GetBytes("HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\nReturn to Camera Companion to check your connection. You can close this tab.");
     await stream.WriteAsync(msg,0,msg.Length);
     if(args["error"]!=null)throw new InvalidOperationException("Sign-in canceled. Your previous account was kept.");
     code=args["code"];issued=args["client_id"]??(saved==null?null:saved.Client);
     Check(!String.IsNullOrEmpty(code)&&!String.IsNullOrEmpty(issued)&&issued!="dynamic_agent_client"&&(saved==null||issued==saved.Client));
    }
   }
  }finally{listener.Stop();}
  var tokens=await Tokens(new Dictionary<string,string>{{"client_id",issued},{"grant_type","authorization_code"},{"code",code},{"redirect_uri",redirect},{"code_verifier",verifier}});
  var claims=await Validate(tokens.Str("id_token"),issued,nonce);
  var existing=Config.Profiles.Find(x=>x.Client==issued);
  Check(existing==null||existing.Subject==claims.Str("sub"));
  var profile=new Profile{Subject=claims.Str("sub"),Email=claims.Str("email"),Client=issued,Welcomed=existing!=null&&existing.Welcomed};
  Update(profile,tokens);
  if(existing!=null)Config.Profiles.Remove(existing);
  Config.Profiles.Add(profile);Config.Active=profile.Client;Save();
  return profile;
 }
}
