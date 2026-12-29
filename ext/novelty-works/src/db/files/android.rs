//! Android document picker via NSH activity results and JNI.

#![allow(unsafe_code)]

use std::path::Path;

use nsh::activity::{RESULT_OK, start_for_result};
use nsh::jni::JNIEnv;
use nsh::jni::objects::{JObject, JValue};

type JniResult<T> = nsh::jni::errors::Result<T>;

fn open_stream<'a>(
    env: &mut JNIEnv<'a>,
    uri: &JObject<'_>,
    method: &str,
    signature: &str,
) -> JniResult<JObject<'a>> {
    let raw = ndk_context::android_context();
    // SAFETY: NSH sets the process-wide context once at startup and it lives for the process.
    let context = unsafe { JObject::from_raw(raw.context().cast()) };
    let context = env.new_local_ref(&context)?;
    let resolver = env
        .call_method(
            &context,
            "getContentResolver",
            "()Landroid/content/ContentResolver;",
            &[],
        )?
        .l()?;
    let uri = env.new_local_ref(uri)?;
    env.call_method(&resolver, method, signature, &[JValue::Object(&uri)])?
        .l()
}

fn build_intent<'a>(env: &mut JNIEnv<'a>, action: &str) -> JniResult<JObject<'a>> {
    let action = env.new_string(action)?;
    env.new_object(
        "android/content/Intent",
        "(Ljava/lang/String;)V",
        &[JValue::Object(&action)],
    )
}

fn read_uri(uri: &JObject<'_>) -> Result<Vec<u8>, String> {
    nsh::with_env(|env| {
        let stream = open_stream(
            env,
            uri,
            "openInputStream",
            "(Landroid/net/Uri;)Ljava/io/InputStream;",
        )?;
        let mut out = Vec::new();
        let buffer = env.new_byte_array(65_536)?;
        loop {
            let read = env
                .call_method(&stream, "read", "([B)I", &[JValue::Object(&buffer)])?
                .i()?;
            if read <= 0 {
                break;
            }
            let bytes = env.convert_byte_array(&buffer)?;
            out.extend_from_slice(&bytes[..read as usize]);
        }
        env.call_method(&stream, "close", "()V", &[])?;
        Ok(out)
    })
    .map_err(|e| e.to_string())
}

fn delete_uri(uri: &JObject<'_>) {
    let _ = nsh::with_env(|env| {
        let raw = ndk_context::android_context();
        // SAFETY: NSH sets the process-wide context once at startup and it lives for the process.
        let context = unsafe { JObject::from_raw(raw.context().cast()) };
        let context = env.new_local_ref(&context)?;
        let resolver = env
            .call_method(
                &context,
                "getContentResolver",
                "()Landroid/content/ContentResolver;",
                &[],
            )?
            .l()?;
        let uri = env.new_local_ref(uri)?;
        env.call_method(
            &resolver,
            "delete",
            "(Landroid/net/Uri;Ljava/lang/String;[Ljava/lang/String;)I",
            &[
                JValue::Object(&uri),
                JValue::Object(&JObject::null()),
                JValue::Object(&JObject::null()),
            ],
        )?;
        Ok(())
    });
}

fn write_uri(uri: &JObject<'_>, bytes: &[u8]) -> Result<(), String> {
    nsh::with_env(|env| {
        let stream = open_stream(
            env,
            uri,
            "openOutputStream",
            "(Landroid/net/Uri;)Ljava/io/OutputStream;",
        )?;
        for chunk in bytes.chunks(65_536) {
            let array = env.byte_array_from_slice(chunk)?;
            let result = env.call_method(&stream, "write", "([B)V", &[JValue::Object(&array)]);
            env.delete_local_ref(array)?;
            result?;
        }
        env.call_method(&stream, "close", "()V", &[])?;
        Ok(())
    })
    .map_err(|e| e.to_string())
}

fn result_uri(data: &nsh::jni::objects::GlobalRef) -> Result<nsh::jni::objects::GlobalRef, String> {
    nsh::with_env(|env| {
        let uri = env
            .call_method(data.as_obj(), "getData", "()Landroid/net/Uri;", &[])?
            .l()?;
        env.new_global_ref(uri)
    })
    .map_err(|e| e.to_string())
}

pub async fn pick_file(cache_dir: &Path) -> Result<Option<String>, String> {
    let started = nsh::with_env(|env| {
        let intent = build_intent(env, "android.intent.action.OPEN_DOCUMENT")?;
        let category = env.new_string("android.intent.category.OPENABLE")?;
        env.call_method(
            &intent,
            "addCategory",
            "(Ljava/lang/String;)Landroid/content/Intent;",
            &[JValue::Object(&category)],
        )?;
        let mime = env.new_string("*/*")?;
        env.call_method(
            &intent,
            "setType",
            "(Ljava/lang/String;)Landroid/content/Intent;",
            &[JValue::Object(&mime)],
        )?;
        let future: std::pin::Pin<
            Box<
                dyn std::future::Future<
                        Output = Result<
                            nsh::activity::ActivityResult,
                            nsh::activity::ActivityError,
                        >,
                    > + Send
                    + 'static,
            >,
        > = Box::pin(start_for_result(env, &intent));
        Ok(future)
    })
    .map_err(|e| e.to_string())?;
    let result = started.await.map_err(|e| e.to_string())?;
    if result.code != RESULT_OK {
        return Ok(None);
    }
    let Some(data) = result.data else {
        return Ok(None);
    };
    let uri = result_uri(&data)?;
    let bytes = read_uri(uri.as_obj())?;
    let dest = cache_dir.join(format!("novelty_pick_{}.db", std::process::id()));
    std::fs::write(&dest, bytes).map_err(|e| e.to_string())?;
    Ok(Some(dest.to_string_lossy().into_owned()))
}

pub async fn save_file(source: &Path, suggested_name: &str) -> Result<Option<String>, String> {
    let started = nsh::with_env(|env| {
        let intent = build_intent(env, "android.intent.action.CREATE_DOCUMENT")?;
        let mime = env.new_string("application/octet-stream")?;
        env.call_method(
            &intent,
            "setType",
            "(Ljava/lang/String;)Landroid/content/Intent;",
            &[JValue::Object(&mime)],
        )?;
        let extra = env.new_string("android.intent.extra.TITLE")?;
        let title = env.new_string(suggested_name)?;
        env.call_method(
            &intent,
            "putExtra",
            "(Ljava/lang/String;Ljava/lang/String;)Landroid/content/Intent;",
            &[JValue::Object(&extra), JValue::Object(&title)],
        )?;
        let future: std::pin::Pin<
            Box<
                dyn std::future::Future<
                        Output = Result<
                            nsh::activity::ActivityResult,
                            nsh::activity::ActivityError,
                        >,
                    > + Send
                    + 'static,
            >,
        > = Box::pin(start_for_result(env, &intent));
        Ok(future)
    })
    .map_err(|e| e.to_string())?;
    let result = started.await.map_err(|e| e.to_string())?;
    if result.code != RESULT_OK {
        return Ok(None);
    }
    let Some(data) = result.data else {
        return Ok(None);
    };
    let uri = result_uri(&data)?;
    let bytes = std::fs::read(source).map_err(|e| e.to_string())?;
    if let Err(e) = write_uri(uri.as_obj(), &bytes) {
        delete_uri(uri.as_obj());
        return Err(e);
    }
    Ok(Some(suggested_name.to_owned()))
}
