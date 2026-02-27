import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { HomeScreen } from "../screens/HomeScreen";
import { DetailScreen } from "../screens/DetailScreen";

export type RootStackParamList = {
  Home: undefined;
  Detail: { problemId: string };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export function AppNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShadowVisible: false,
        headerTitleStyle: { fontSize: 16 }
      }}
    >
      <Stack.Screen name="Home" component={HomeScreen} options={{ title: "Cattle Shorts" }} />
      <Stack.Screen name="Detail" component={DetailScreen} options={{ title: "Problem Detail" }} />
    </Stack.Navigator>
  );
}
