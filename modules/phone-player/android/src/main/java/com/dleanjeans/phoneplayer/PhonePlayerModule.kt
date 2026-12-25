package com.dleanjeans.phoneplayer

import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PhonePlayerModule : Module() {
  private val player by lazy { PhonePlayer(appContext.reactContext ?: throw Exceptions.ReactContextLost()) }

  override fun definition() = ModuleDefinition {
    Name("PhonePlayer")

    AsyncFunction("getState") { player.state() }
    AsyncFunction("play") { player.play() }
    AsyncFunction("pause") { player.pause() }
    AsyncFunction("seekTo") { positionMs: Double -> player.seekTo(positionMs) }
    AsyncFunction("playFromSearch") { title: String, artist: String -> player.playFromSearch(title, artist) }
    AsyncFunction("openAndPlay") { title: String, artist: String -> player.openAndPlay(title, artist) }
  }
}
